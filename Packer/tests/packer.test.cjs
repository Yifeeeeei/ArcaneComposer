const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
    constructor() {
        this.dataset = {};
        this.style = { setProperty() {} };
        this.children = [];
        this.hidden = false;
        this.disabled = false;
        this.textContent = '';
        this.classes = new Set();
        this.classList = {
            add: name => this.classes.add(name),
            remove: name => this.classes.delete(name),
            replace: (from, to) => { this.classes.delete(from); this.classes.add(to); },
            toggle: (name, active) => active ? this.classes.add(name) : this.classes.delete(name)
        };
    }
    setAttribute() {}
    addEventListener() {}
    append(...items) { this.children.push(...items); }
    appendChild(item) { this.children.push(item); }
    replaceChildren() { this.children = []; }
    getAnimations() { return []; }
}

async function simulator(storage = new Map(), number = '1121001') {
    const elements = new Map();
    const element = id => {
        if (!elements.has(id)) elements.set(id, new Element());
        return elements.get(id);
    };
    const context = {
        document: {
            getElementById: element, querySelector: element,
            querySelectorAll: () => [], createElement: () => new Element(), addEventListener() {}
        },
        localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
        window: { matchMedia: query => ({ matches: query.includes('reduced-motion') }) },
        fetch: async () => ({ ok: true, json: async () => [{ number, name: '测试卡牌', output_path: 'test.jpg' }] }),
        AbortController, setTimeout, clearTimeout, console, Math
    };
    vm.createContext(context);
    for (const file of ['global_vars.js', 'card_obj.js', 'main.js']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '../scripts', file), 'utf8'), context);
    }
    await new Promise(setImmediate);
    return { context, element, storage, run: code => vm.runInContext(code, context) };
}

test('accumulates only pack and rare counts across packs and reloads', async () => {
    const sim = await simulator();
    await sim.context.openpack();
    await sim.context.revealAll();
    await sim.context.openpack();
    await sim.context.revealAll();
    assert.equal(Number(sim.element('pack_count').textContent), 2);
    assert.equal(Number(sim.element('rare_count').textContent), 0);
    const restored = await simulator(sim.storage);
    assert.equal(Number(restored.element('pack_count').textContent), 2);
    assert.deepEqual(JSON.parse(sim.storage.get('arcane_packer_collection_v1')), {version:2,packs:2,rare:0});
});

test('legendary and character cards share a counter without double counting a reveal', async () => {
    for (const number of ['1111001', '4111001']) {
        const sim = await simulator(new Map(), number);
        try {
            await sim.context.openpack();
            sim.run('packCards[0].reveal(); packCards[0].reveal();');
            assert.equal(sim.run('packCards[0].cardElement.classes.has("rare-spotlight")'), true);
            assert.equal(Number(sim.element('rare_count').textContent), 1);
            const restored = await simulator(sim.storage);
            assert.equal(Number(restored.element('rare_count').textContent), 1);
        } finally {
            sim.context.clearRareCelebration();
        }
    }
});

test('migrates earlier detailed records to two counters and removes stored card details', async () => {
    const storage = new Map([['arcane_packer_collection_v1', JSON.stringify({ version:1, packs:2, cards:[
        {info:{number:'1121001'},count:8},
        {info:{number:'1111001'},count:3},
        {info:{number:'4111001'},count:1}
    ] })]]);
    const sim = await simulator(storage);
    assert.equal(Number(sim.element('pack_count').textContent), 2);
    assert.equal(Number(sim.element('rare_count').textContent), 4);
    assert.deepEqual(JSON.parse(storage.get('arcane_packer_collection_v1')), {version:2,packs:2,rare:4});
});

test('rejects impossible saved rare counts', async () => {
    const storage = new Map([['arcane_packer_collection_v1', JSON.stringify({version:2,packs:1,rare:7})]]);
    const sim = await simulator(storage);
    assert.equal(Number(sim.element('rare_count').textContent), 0);
    assert.equal(Number(sim.element('pack_count').textContent), 0);
});

test('composer and pack simulator load card images directly from GitHub with normalized paths', async () => {
    const info = {number:'4111001', name:'测试卡牌', output_path:'output\\基础包\\人物\\火\\4111001.jpg'};
    const expected = 'https://raw.githubusercontent.com/Yifeeeeei/ArcaneImages/main/' + encodeURI('output/基础包/人物/火/4111001.jpg');
    const utils = fs.readFileSync(path.join(__dirname, '../../scripts/utils.js'), 'utf8');
    const composerUrl = vm.runInNewContext(utils + '\nget_image_src(info)', {info});
    assert.equal(composerUrl, expected);
    const sim = await simulator();
    sim.context.info = info;
    assert.equal(sim.run('new CardObject(info, 0, () => {}, () => {}).frontElement.src'), expected);
});
