'use strict';
// Vetro Shard « Cinéma » : applique un préréglage image cinéma à la source affichée.
// Mêmes appels D-Bus que les réglages TV de Vetro (org.tizen.tv.avoc.AvOutputControl).
// ES5 : l'hôte des shards tourne sur Node 4.4 sur les vieux téléviseurs.
var fs = require('fs');

module.exports = function (ctx) {
    var PREFIX = 'busctl --system call org.tizen.tv.avoc /org/tizen/tv/avoc org.tizen.tv.avoc.AvOutputControl ';
    var FILMMAKER_SDR = 655360;
    var FILMMAKER_HDR = 655361;

    var PAGE = '';
    try { PAGE = fs.readFileSync(ctx.dir + '/page.html', 'utf8'); } catch (e) { PAGE = '<!doctype html><meta charset="utf-8"><p>page.html manquant</p>'; }

    function modeName(id) {
        switch (id) {
            case 65536: case 393224: return 'Dynamic';
            case 65541: return 'Entertain';
            case 65537: case 393216: case 458753: case 458756: case 327705: return 'Standard';
            case 65552: case 393227: case 458775: case 458776: return 'Eco';
            case 65542: return 'Natural';
            case 65538: case 393217: return 'Movie';
            case 65539: case 393218: return 'Calibrated Night';
            case 65540: case 393219: return 'Calibrated Day';
            case 589824: case 589825: return 'Adaptive Picture';
            case 655360: case 655361: return 'Filmmaker Mode';
            case 65547: case 393222: return 'Game';
            case 327687: return 'See colours';
            default: return id == null ? '' : ('mode ' + id);
        }
    }

    var STEPS = [
        { id: 'sharpness', label: 'Netteté', get: 'GetSharpness', args: 'i 0', set: 'SetSharpness', sig: 'yi', sdr: 0, hdr: 0 },
        { id: 'color', label: 'Couleur', get: 'GetColorStrength', args: 'i 0', set: 'SetColorStrength', sig: 'yi', sdr: 25, hdr: 25 },
        { id: 'contrast', label: 'Contraste', get: 'GetContrast', args: 'i 0', set: 'SetContrast', sig: 'yi', sdr: 45, hdr: 50 },
        { id: 'backlight', label: 'Rétroéclairage', get: 'GetBacklight', args: 'i 0', set: 'SetBacklight', sig: 'ii', sdr: 20, hdr: 50 },
        { id: 'ledClearMotion', label: 'LED Clear Motion', get: 'GetLedClearMotion', args: 'i 0', set: 'SetLedClearMotion', sig: 'ii', sdr: 0, hdr: 0 }
    ];
    var READS = [
        { id: 'pictureMode', get: 'GetPictureMode', args: 'i 1' },
        { id: 'sharpness', get: 'GetSharpness', args: 'i 0' },
        { id: 'color', get: 'GetColorStrength', args: 'i 0' },
        { id: 'contrast', get: 'GetContrast', args: 'i 0' },
        { id: 'backlight', get: 'GetBacklight', args: 'i 0' },
        { id: 'ledClearMotion', get: 'GetLedClearMotion', args: 'i 0' }
    ];

    var state = { busy: false, message: '', error: null, at: 0, rows: null, current: null, hdr: null };

    function snapshot() {
        return { busy: state.busy, message: state.message, error: state.error, at: state.at, rows: state.rows, current: state.current, hdr: state.hdr };
    }
    function json(res, body) {
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
        res.end(JSON.stringify(body));
    }
    function textOf(r) { return String((r && r.stdout) || '').trim(); }
    function errText(r) { return String((r && (r.stderr || r.stdout)) || '').trim() || ('exit ' + (r && r.exit_code)); }
    function ints(text) {
        var m = String(text || '').match(/-?\d+/g);
        if (!m) return [];
        var out = [];
        for (var i = 0; i < m.length; i++) out.push(parseInt(m[i], 10));
        return out;
    }
    function run(command, timeout) {
        return ctx.execute(command, timeout).then(function (r) { return r || {}; }, function (e) {
            return { exit_code: -1, stdout: '', stderr: String((e && e.message) || e) };
        });
    }
    // Lecture brute : renvoie la valeur et le texte exact de la TV (pour le diagnostic).
    function readRaw(get, args) {
        return run(PREFIX + get + (args ? ' ' + args : ''), 5000).then(function (r) {
            if (r.exit_code) return { ok: false, value: null, raw: errText(r).slice(0, 120) };
            var a = ints(r.stdout);
            if (!a.length) return { ok: false, value: null, raw: (textOf(r) || 'réponse vide').slice(0, 120) };
            // Les lectures Vetro : <signature> <valeur> <code> (code 0 = OK)
            var ok = a.length < 2 || a[a.length - 1] === 0;
            return { ok: ok, value: a[0], raw: textOf(r).slice(0, 120) };
        });
    }
    function readOne(get, args) {
        return readRaw(get, args).then(function (x) { return x.ok ? x.value : null; });
    }
    function writeOne(set, sig, value) {
        return run(PREFIX + set + ' ' + sig + ' ' + value + (sig.length > 1 ? ' 0' : ''), 6000).then(function (r) {
            if (r.exit_code) return { ok: false, detail: errText(r) };
            var a = ints(r.stdout);
            if (!a.length || a[0] !== 0) return { ok: false, detail: 'réponse TV : ' + (textOf(r) || '?') };
            return { ok: true, detail: '' };
        });
    }
    // Lecture en une seule commande : echo marqueur, commande, echo marqueur, ...
    function readCurrent() {
        var parts = [];
        for (var i = 0; i < READS.length; i++) {
            var f = READS[i];
            parts.push('echo __' + f.id + '__; ' + PREFIX + f.get + (f.args ? ' ' + f.args : ''));
        }
        return run(parts.join('; '), 15000).then(function (r) {
            var out = {};
            var seg = String((r && r.stdout) || '').split(/__([a-zA-Z]+)__/);
            for (var j = 1; j + 1 < seg.length; j += 2) {
                var a = ints(seg[j + 1]);
                if (a.length && (a.length < 2 || a[a.length - 1] === 0)) out[seg[j]] = a[0];
            }
            return out;
        });
    }
    function checkOffered(id) {
        return run(PREFIX + 'CheckPictureModeByMode i ' + id, 5000).then(function (r) {
            if (r.exit_code) return { offered: false, value: null, raw: errText(r).slice(0, 120) };
            var a = ints(r.stdout);
            var v = a.length ? a[a.length - 1] : null;
            return { offered: v === 1, value: v, raw: (textOf(r) || 'réponse vide').slice(0, 120) };
        });
    }
    function doStep(step, hdr) {
        var want = hdr ? step.hdr : step.sdr;
        return readOne(step.get, step.args).then(function (before) {
            if (before === want) {
                return { id: step.id, label: step.label, value: want, before: before, after: before, ok: true, changed: false, detail: '' };
            }
            return writeOne(step.set, step.sig, want).then(function (w) {
                if (!w.ok) return { id: step.id, label: step.label, value: want, before: before, after: null, ok: false, changed: false, detail: w.detail };
                return readOne(step.get, step.args).then(function (after) {
                    var ok = after === want;
                    return { id: step.id, label: step.label, value: want, before: before, after: after, ok: ok, changed: true, detail: ok ? '' : ('relu ' + after) };
                });
            });
        });
    }
    function trouble(diag) {
        var d = [];
        d.push('mode actuel : ' + (diag.current == null ? '?' : modeName(diag.current) + ' (' + diag.current + ')'));
        d.push('contrôle Filmmaker SDR : ' + (diag.sdr ? diag.sdr.raw : '?'));
        d.push('contrôle Filmmaker HDR : ' + (diag.hdrCheck ? diag.hdrCheck.raw : '?'));
        return 'Impossible de passer en Filmmaker Mode sur cette source (' + d.join(' ; ') + '). ' +
            'Si la TV affiche le lanceur Vetro ou un menu (pas une image), reviens sur la source HDMI/TV puis réessaie ; sinon choisis Filmmaker Mode à la télécommande.';
    }
    // Essaie les modes dans l'ordre ; renvoie {id} du premier accepté et relu, sinon jette le diagnostic.
    function tryModes(list, i, diag) {
        return run(PREFIX + 'SetPictureMode ii ' + list[i] + ' 1', 8000).then(function (r) {
            var accepted = !r.exit_code && ints(r.stdout)[0] === 0;
            if (!accepted) return null;
            return readRaw('GetPictureMode', 'i 1').then(function (m) {
                return (m.ok && m.value === list[i]) ? { id: list[i] } : null;
            });
        }).then(function (got) {
            if (got) return got;
            if (i + 1 < list.length) return tryModes(list, i + 1, diag);
            throw new Error(trouble(diag));
        });
    }

    function applyPreset() {
        if (state.busy) return Promise.resolve(snapshot());
        state.busy = true; state.error = null; state.rows = null; state.current = null;
        state.message = 'Lecture du mode image…'; state.at = Date.now();

        var hdr = false, target = null, rows = [], diag = {};

        return readRaw('GetPictureMode', 'i 1').then(function (cur) {
            diag.current = cur.value;
            return checkOffered(FILMMAKER_SDR);
        }).then(function (sdr) {
            diag.sdr = sdr;
            return checkOffered(FILMMAKER_HDR).then(function (h) {
                diag.hdrCheck = h;
                var tries = [];
                if (h.offered) tries.push(FILMMAKER_HDR);
                if (sdr.offered) tries.push(FILMMAKER_SDR);
                if (!tries.length) tries = [FILMMAKER_SDR, FILMMAKER_HDR]; // on tente quand même
                state.message = 'Passage en Filmmaker Mode…';
                return tryModes(tries, 0, diag);
            });
        }).then(function (got) {
            target = got.id;
            hdr = target === FILMMAKER_HDR;
            state.hdr = hdr;
            return readRaw('GetPictureMode', 'i 1');
        }).then(function (check) {
            if (!check.ok || check.value !== target) {
                throw new Error('La TV a gardé ' + (check.value == null ? 'un mode inconnu' : modeName(check.value) + ' (' + check.value + ')') + ' au lieu de Filmmaker Mode (' + (check.raw || check.value) + ').');
            }
            state.message = 'Réglages en cours…';
            var chain = Promise.resolve();
            for (var i = 0; i < STEPS.length; i++) {
                (function (step) {
                    chain = chain.then(function () { return doStep(step, hdr).then(function (row) { rows.push(row); }); });
                })(STEPS[i]);
            }
            return chain;
        }).then(function () {
            state.rows = rows;
            var failed = 0;
            for (var i = 0; i < rows.length; i++) if (!rows[i].ok) failed++;
            state.at = Date.now();
            state.message = failed ? ('Préréglage appliqué avec ' + failed + ' échec(s).') : 'Préréglage cinéma appliqué.';
        }).catch(function (e) {
            state.error = String((e && e.message) || e);
            state.message = state.error;
            state.at = Date.now();
        }).then(function () {
            state.busy = false;
            return snapshot();
        });
    }

    return {
        start: function () { state.error = null; state.message = ''; },
        stop: function () { /* rien à libérer */ },
        status: function () { return snapshot(); },
        route: function (req, res, sub) {
            if (sub === 'ui' && req.method === 'GET') {
                res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
                res.end(PAGE);
                return true;
            }
            if (sub === 'state' && req.method === 'GET') { json(res, snapshot()); return true; }
            if (sub === 'read' && req.method === 'GET') {
                readCurrent().then(function (cur) {
                    state.current = cur; state.rows = null; state.error = null; state.message = 'Réglages lus sur la source affichée.';
                    json(res, snapshot());
                }, function (e) { state.error = String((e && e.message) || e); json(res, snapshot()); });
                return true;
            }
            if (sub === 'apply' && req.method === 'POST') {
                applyPreset().then(function (s) { json(res, s); });
                return true;
            }
            return false;
        }
    };
};
