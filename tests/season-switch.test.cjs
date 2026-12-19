const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const page = name => readFileSync(join(__dirname, '..', name), 'utf8');
const winter = page('index.html');
const regular = page('regular.html');
const switchCode = winter.match(/<script id="season-switch">([\s\S]*?)<\/script>/)[1];
const addressCode = regular.match(/<script id="regular-address">([\s\S]*?)<\/script>/)[1];
const midnight = Date.UTC(2026, 11, 25, 15);
const entry = 'https://abs-mart.net/amidakuji/?from=test#board';

function visit(time, normal = false) {
    const state = { time, playing: false, editing: false, navigation: [], events: {} };
    const location = new URL(normal ? './regular.html?from=test#board' : entry, entry);
    location.replace = path => state.navigation.push(new URL(path, location).href);
    const addEventListener = (name, callback) => { state.events[name] = callback; };
    const document = {
        addEventListener, body: null,
        getElementById: () => ({ value: '1' }),
        querySelector: () => state.editing
    };
    vm.runInNewContext(normal ? addressCode : switchCode, {
        location, document, window: { addEventListener },
        history: { replaceState: (_, title, path) => { state.address = new URL(path, location).href; } },
        Date: { parse: Date.parse, now: () => state.time },
        setTimeout: (callback, delay) => { state.next = callback; state.delay = delay; return 1; },
        clearTimeout: () => { state.next = null; }
    });
    document.body = { classList: { contains: () => state.playing } };
    return state;
}

test('Christmas ends exactly at midnight in Japan, with the same site address and saved data keys', () => {
    const before = visit(midnight - 1);
    assert.deepEqual(before.navigation, []);
    assert.equal(before.delay, 1);
    before.time++;
    before.next();
    before.events.pageshow();
    const expected = ['https://abs-mart.net/amidakuji/regular.html?from=test#board'];
    assert.deepEqual(before.navigation, expected);
    assert.deepEqual(visit(midnight).navigation, expected);
    assert.deepEqual(visit(Date.UTC(2027, 0, 1)).navigation, expected);
    assert.equal(visit(midnight, true).address, entry);
    assert.deepEqual(visit(midnight - 1, true).navigation, ['https://abs-mart.net/amidakuji/index.html?from=test#board']);
    for (const key of ['STORAGE_KEY', 'STOCK_KEY', 'STOCK_CLOUD_KEY']) {
        const declaration = winter.match(new RegExp('const ' + key + ' = [^;]+;'))[0];
        assert.ok(regular.includes(declaration));
    }
    assert.match(winter, /logo-christmas/);
    assert.doesNotMatch(regular, /assets\/christmas\//);
    for (const file of ['assets/logo.png', 'assets/gal-main.png', 'assets/gal-eat.png', 'あたり.mp4']) {
        assert.ok(regular.includes(file) && pageBytes(file) > 0);
    }
});

function pageBytes(file) {
    return readFileSync(join(__dirname, '..', file)).length;
}

test('an active draw or edit is not interrupted, and an idle tab switches after waking', () => {
    const tab = visit(midnight - 7 * 86400000);
    assert.ok(tab.delay > 0 && tab.delay <= 86400000);
    tab.time = midnight + 60000;
    tab.playing = true;
    tab.events.visibilitychange();
    assert.deepEqual(tab.navigation, []);
    tab.playing = false;
    tab.editing = true;
    tab.next();
    assert.deepEqual(tab.navigation, []);
    tab.editing = false;
    tab.next();
    assert.equal(tab.navigation.length, 1);
});
