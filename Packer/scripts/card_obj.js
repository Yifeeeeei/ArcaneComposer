class CardObject {
    constructor(info, index, onReveal, onInspect) {
        this.info = info;
        this.frontup = false;
        this.cardElement = document.createElement("button");
        this.cardElement.type = "button";
        this.cardElement.className = "card-slot backup";
        this.cardElement.style.setProperty("--deal-delay", `${index * 85}ms`);
        this.cardElement.setAttribute("aria-label", `揭示第 ${index + 1} 张卡牌`);
        this.cardElement.disabled = true;

        const card = document.createElement("span");
        card.className = "card";
        const back = document.createElement("span");
        back.className = "card-back";
        back.setAttribute("aria-hidden", "true");
        const emblem = document.createElement("img");
        emblem.src = "../resources/theme/emblem.png";
        emblem.alt = "";
        const inscription = document.createElement("span");
        inscription.textContent = "Era of Arcane";
        back.append(emblem, inscription);

        const front = document.createElement("span");
        front.className = "card-front";
        front.setAttribute("aria-hidden", "true");
        const fallback = document.createElement("span");
        fallback.className = "image-fallback";
        fallback.textContent = `${info.name}\n卡图加载中……`;
        this.frontElement = document.createElement("img");
        this.frontElement.alt = "";
        this.frontElement.addEventListener("load", () => {
            this.frontElement.classList.add("loaded");
            fallback.hidden = true;
        });
        this.frontElement.addEventListener("error", () => {
            fallback.hidden = false;
            fallback.textContent = `${info.name}\n卡图暂未载入`;
        });
        this.frontElement.src = `${imageRepoBase}/${encodeURI(info.output_path.replace(/\\/g, "/"))}`;
        front.append(fallback, this.frontElement);
        card.append(back, front);

        this.caption = document.createElement("span");
        this.caption.className = "card-caption";
        const name = document.createElement("strong");
        name.textContent = info.name;
        const kind = document.createElement("small");
        kind.textContent = this.kind();
        this.caption.append(name, kind);
        this.caption.setAttribute("aria-hidden", "true");
        this.cardElement.append(card, this.caption);
        this.cardElement.addEventListener("click", () => {
            if (this.frontup) onInspect(this);
            else this.reveal(onReveal);
        });
        this.onReveal = onReveal;
    }

    isLegend() {
        const number = String(this.info.number);
        return number[0] === "4" || number[2] === "1";
    }

    kind() {
        return getCardKind(this.info);
    }

    reveal(onReveal = this.onReveal) {
        if (this.frontup || this.cardElement.disabled) return;
        this.frontup = true;
        this.cardElement.classList.replace("backup", "frontup");
        this.cardElement.classList.toggle("legend", this.isLegend());
        this.cardElement.setAttribute("aria-label", `查看${this.kind()}卡牌：${this.info.name}`);
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            this.playParticleEffect();
        }
        onReveal(this);
    }

    setParent(parentNode) {
        parentNode.appendChild(this.cardElement);
    }

    playParticleEffect() {
        const particles = document.createElement("span");
        particles.className = "particle-container";
        particles.setAttribute("aria-hidden", "true");
        const count = this.isLegend() ? 64 : 12;
        for (let i = 0; i < count; i++) {
            const particle = document.createElement("i");
            const angle = (Math.PI * 2 * i) / count;
            const distance = 35 + Math.random() * (this.isLegend() ? 95 : 40);
            particle.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
            particle.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
            particle.style.setProperty("--duration", `${600 + Math.random() * 450}ms`);
            particles.appendChild(particle);
        }
        this.cardElement.appendChild(particles);
        setTimeout(() => particles.remove(), 1500);
    }
}
