const imageRepoBase = "https://raw.githubusercontent.com/Yifeeeeei/ArcaneImages/main";
const table = document.querySelector(".opening-table");
const container = document.getElementById("pack_cards");
const openButton = document.getElementById("openpack");
const revealAllButton = document.getElementById("reveal_all");
const sealedPack = document.getElementById("sealed_pack");
const statusLine = document.getElementById("pack_status");
let packCards = [];
let packsOpened = 0;
let busy = false;
let loadFailed = false;
const statsKey = "arcane_packer_collection_v1";
let rareCardsOpened = 0;
let rareTimer;
let spotlightCard;

const motionDelay = (ms) => new Promise(resolve => setTimeout(resolve,
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : ms));

async function loadCatalog(url) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data) || !data.some(info => info.number && info.name && info.output_path)) {
            throw new Error("Invalid card catalog");
        }
        return data;
    } finally {
        clearTimeout(timeout);
    }
}

async function setup() {
    openButton.disabled = true;
    openButton.textContent = "正在准备……";
    statusLine.textContent = "正在读取卡牌资料……";
    try {
        let data;
        try {
            data = await loadCatalog(`${imageRepoBase}/output/all_card_infos.json`);
        } catch {
            // A small bundled catalog keeps the simulator usable when the remote catalog stalls.
            data = await loadCatalog("./resources/card-catalog.json");
        }
        if (!Array.isArray(data)) throw new Error("Invalid card data");
        all_card_infos = data.filter(info => info.number && info.name && info.output_path && getWeightByCardNumber(String(info.number)) > 0);
        if (!all_card_infos.length) throw new Error("No cards available");
        loadFailed = false;
        table.dataset.state = "idle";
        openButton.textContent = "开启卡包";
        sealedPack.disabled = false;
        document.getElementById("seal_hint").textContent = "点击卡包，解开封印";
        statusLine.textContent = "卡牌已备齐，等待你的第一包。";
    } catch (error) {
        loadFailed = true;
        table.dataset.state = "error";
        openButton.textContent = "重新加载";
        document.getElementById("seal_hint").textContent = "卡牌资料暂时无法读取";
        statusLine.textContent = "加载失败，请检查网络后重试。";
        console.error("Unable to load card data:", error);
    }
    openButton.disabled = false;
}

async function openpack() {
    if (busy || !all_card_infos?.length) return;
    busy = true;
    clearRareCelebration();
    openButton.disabled = true;
    revealAllButton.disabled = true;
    sealedPack.disabled = true;
    table.dataset.state = "opening";
    statusLine.textContent = "封印正在解开……";
    // Clear the previous pack before the new deal so captions and effects reset together.
    container.replaceChildren();
    container.hidden = true;
    const scene = document.getElementById("sealed_scene");
    scene.hidden = false;
    await motionDelay(520);

    packCards = drawNByWeight(all_card_infos, info => getWeightByCardNumber(String(info.number)), 6, true)
        .map((info, index) => new CardObject(info, index, handleCardReveal, inspectCard));
    packCards.forEach(card => card.setParent(container));
    scene.hidden = true;
    container.hidden = false;
    table.dataset.state = "dealing";
    document.getElementById("table_title").textContent = "封印已解开";
    document.getElementById("reveal_progress").textContent = "已揭示 0 / 6";
    document.querySelectorAll(".reveal-track span").forEach(dot => dot.classList.remove("revealed"));
    packsOpened++;
    document.getElementById("pack_count").textContent = packsOpened;
    saveStats();
    await motionDelay(720);
    packCards.forEach(card => { card.cardElement.disabled = false; });
    table.dataset.state = "revealing";
    busy = false;
    updateProgress();
}

function updateProgress() {
    const revealed = packCards.filter(card => card.frontup);
    document.getElementById("reveal_progress").textContent = `已揭示 ${revealed.length} / 6`;
    document.querySelectorAll(".reveal-track span").forEach((dot, index) => dot.classList.toggle("revealed", index < revealed.length));
    const complete = revealed.length === 6;
    if (complete) {
        table.dataset.state = "complete";
        document.getElementById("table_title").textContent = "本包收藏";
        const heroes = revealed.filter(card => card.kind() === "人物").length;
        const legends = revealed.filter(card => card.kind() === "传奇").length;
        statusLine.textContent = `六张卡牌已全部揭示${heroes || legends ? `，其中${[heroes ? `${heroes} 张人物` : "", legends ? `${legends} 张传奇` : ""].filter(Boolean).join("、")}` : ""}。`;
    } else {
        statusLine.textContent = revealed.length ? "继续揭示，看看下一张会是谁。" : "点击任意卡牌，或按空格逐张揭示。";
    }
    openButton.textContent = complete ? "再开一包" : "揭示下一张";
    openButton.disabled = busy;
    revealAllButton.disabled = complete || busy;
}

function revealNext() {
    if (busy || openButton.disabled) return;
    if (loadFailed) { setup(); return; }
    const next = packCards.find(card => !card.frontup);
    if (next) {
        next.reveal();
        if (window.matchMedia("(max-width: 600px)").matches) {
            next.cardElement.scrollIntoView({
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
                block: "center"
            });
        }
    } else openpack();
}

async function revealAll() {
    if (busy || !packCards.some(card => !card.frontup)) return;
    busy = true;
    openButton.disabled = true;
    revealAllButton.disabled = true;
    for (const card of packCards) {
        if (!card.frontup) {
            card.reveal();
            await motionDelay(card.isLegend() ? 1900 : 170);
        }
    }
    busy = false;
    updateProgress();
}

function getCardKind(info) {
    const number = String(info.number);
    return number[0] === "4" ? "人物" : number[2] === "1" ? "传奇" : "普通";
}

function clearRareCelebration() {
    clearTimeout(rareTimer);
    table.classList.remove("rare-active");
    spotlightCard?.cardElement.classList.remove("rare-spotlight");
    spotlightCard = null;
}

function celebrateRare(card) {
    clearRareCelebration();
    spotlightCard = card;
    card.cardElement.classList.add("rare-spotlight");
    table.classList.add("rare-active");
    rareTimer = setTimeout(clearRareCelebration, 2600);
}

function handleCardReveal(card) {
    if (card.isLegend()) {
        rareCardsOpened++;
        saveStats();
        renderStats();
    }
    updateProgress();
    if (card.isLegend()) celebrateRare(card);
}

function restoreStats() {
    try {
        const raw = localStorage.getItem(statsKey);
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (!Number.isSafeInteger(saved.packs) || saved.packs < 0) return;
        let rare = 0;
        if (saved.version === 2) {
            if (!Number.isSafeInteger(saved.rare) || saved.rare < 0 || saved.rare > saved.packs * 6) return;
            rare = saved.rare;
        } else if (saved.version === 1 && Array.isArray(saved.cards)) {
            // Keep existing totals while discarding the earlier detailed collection.
            let total = 0;
            const seen = new Set();
            for (const entry of saved.cards) {
                const number = entry?.info?.number;
                if (typeof number !== "string" || !/^\d{7}$/.test(number) || !Number.isSafeInteger(entry.count) || entry.count < 1 || seen.has(number)) return;
                seen.add(number);
                total += entry.count;
                if (!Number.isSafeInteger(total) || total > saved.packs * 6) return;
                if (getCardKind(entry.info) !== "普通") rare += entry.count;
            }
        } else return;
        packsOpened = saved.packs;
        rareCardsOpened = rare;
    } catch {
        // The two counters still work for this page when browser storage is unavailable.
    }
}

function saveStats() {
    try {
        localStorage.setItem(statsKey, JSON.stringify({ version:2, packs:packsOpened, rare:rareCardsOpened }));
    } catch {
        // Storage availability must not interrupt opening a pack.
    }
}

function renderStats() {
    document.getElementById("pack_count").textContent = packsOpened;
    document.getElementById("rare_count").textContent = rareCardsOpened;
}

function inspectCard(card) {
    const dialog = document.getElementById("card_detail");
    const image = document.getElementById("detail_image");
    image.src = card.frontElement.src;
    image.alt = card.info.name;
    document.getElementById("detail_name").textContent = card.info.name;
    document.getElementById("detail_kind").textContent = card.kind();
    dialog.showModal();
}

function getWeightByCardNumber(cardNumber) {
    if (cardNumber[0] === "4" || cardNumber[2] === "1") return 20;
    if (cardNumber[2] === "0") return 0;
    return 100;
}

function drawNByWeight(list, weightFunc, n, canDupe) {
    const pool = list.slice();
    const weights = pool.map(weightFunc);
    let totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    const results = [];
    while (results.length < n && pool.length && totalWeight > 0) {
        let random = Math.random() * totalWeight;
        let index = weights.findIndex(weight => (random -= weight) < 0);
        if (index < 0) index = pool.length - 1;
        results.push(pool[index]);
        if (!canDupe) {
            totalWeight -= weights[index];
            pool.splice(index, 1);
            weights.splice(index, 1);
        }
    }
    return results;
}

openButton.addEventListener("click", revealNext);
sealedPack.addEventListener("click", openpack);
revealAllButton.addEventListener("click", revealAll);
const detailDialog = document.getElementById("card_detail");
document.getElementById("close_detail").addEventListener("click", () => detailDialog.close());
detailDialog.addEventListener("click", event => {
    if (event.target === detailDialog) {
        const bounds = detailDialog.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) detailDialog.close();
    }
});
document.addEventListener("keydown", event => {
    if (event.code !== "Space" || detailDialog.open || event.target.closest("a, input, textarea, select, [contenteditable]")) return;
    const button = event.target.closest("button");
    if (button && !button.matches("#openpack, #sealed_pack, .card-slot")) return;
    event.preventDefault();
    if (!event.repeat) revealNext();
});
restoreStats();
saveStats();
renderStats();
setup();
