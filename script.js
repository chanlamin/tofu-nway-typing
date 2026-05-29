/**
 * Tofu Nway Typing Engine
 * Handcrafted with care for the Myanmar Unicode Community.
 */

// Native phrases used to feed practice cycles
const PROMPTS_MM = [
    "ကျွန်တော်စာရိုက်ချင်တယ်။",
    "မြန်မာစာတွေကိုလေ့ကျင့်ပါ။",
    "အမြန်နှုန်းနှင့်တိကျမှုကိုတွက်ပါ။",
    "ကီးဘုတ်ကိုအသုံးပြုလေ့ကျင့်ခြင်းသည် အားကောင်းစေသည်။",
    "ကျွန်တော်တို့သည် မြန်မာစာနှင့် အင်္ဂလိပ်စာနှစ်ဘက်လုံးကို ဖြေရှင်းနိုင်သည်။",
    "ဒီစာကြောင်းကို တိကျစွာ ရိုက်ပါ။",
    "လက်ကိုဖြန့်၍ လမ်းကြောင်းကို ကြည့်ပါ။",
    "နေ့စဉ်လေ့ကျင့်ခြင်းက သင့်ကို ကောင်းမွန်စေပါမည်။",
    "စာလုံးမှန်မှန် ရိုက်ပါ။",
    "မြန်မာစာ တစ်လုံးချင်းစီကို စည်းကမ်းတကျ ရိုက်ပါ။",
    "Unicode ကို အသုံးပြု၍ မြန်မာစာကို ရိုက်နိုင်သည်။",
    "ဒီအပလီကေးရှင်းက သင့်ကို ကူညီပေးမယ်။"
];

const MATS_MM = [
    "Unicode ကို အသုံးပြုသော မြန်မာစာရိုက်စနစ်သည် အရေးကြီးသည်။",
    "မြန်မာနိုင်ငံတွင် လေ့လာရန် နေရာကောင်းများစွာရှိသည်။",
    "ကျောင်းသားများသည် လေ့ကျင့်မှုဖြင့် တိုးတက်နိုင်သည်။",
    "ကွန်ပျူတာနှင့် ကီးဘုတ်သည် အလုပ်လုပ်ရာတွင် အလွန်အသုံးဝင်သည်။",
    "စာရိုက်မြန်နှုန်းနှင့် တိကျမှုကို တစ်ပြိုင်နက် တိုးတက်စေနိုင်သည်။"
];

// UI Element Selector Hooks
const modeSelect = document.getElementById("mode");
const restartBtn = document.getElementById("restart");
const promptEl = document.getElementById("prompt");
const typedEl = document.getElementById("typed");
const timeEl = document.getElementById("time");
const wpmEl = document.getElementById("wpm");
const accEl = document.getElementById("acc");
const charsEl = document.getElementById("chars");
const highEl = document.getElementById("high");
const donateBtn = document.getElementById("donateBtn");
const finishBanner = document.getElementById("finishBanner");

// Engine Runtime State Flags
let timer = null;
let timeLeft = 60;
let targetText = "";
let targetUnits = [];
let typedUnits = [];
let startTime = null;
let finished = false;

/**
 * Normalizes input text strings to prevent hidden spaces or composition order variations
 * from breaking text evaluation comparisons.
 */
function cleanText(textString) {
    return (textString || "")
        .normalize("NFC")
        .replace(/[\u200B-\u200D\uFEFF]/g, "") // Clear invisible word breaks
        .trim()
        .replace(/\s+/g, " ");
}

/**
 * Splits strings into dynamic visual clusters (Graphemes) cleanly so multi-layer
 * Burmese vowel markings behave correctly as single interactive blocks.
 */
function splitGraphemes(text) {
    if (window.Intl && Intl.Segmenter) {
        const segmenter = new Intl.Segmenter("my", { granularity: "grapheme" });
        return Array.from(segmenter.segment(text), item => item.segment);
    }
    return Array.from(text); // Fallback configuration array for legacy machines
}

// LocalStorage Highscore Utilities
function loadHighScore() {
    return parseInt(localStorage.getItem("tofuNwayHighWPM") || "0", 10);
}

function evaluateAndSaveHighScore(currentWpm) {
    const record = loadHighScore();
    if (currentWpm > record) {
        localStorage.setItem("tofuNwayHighWPM", String(currentWpm));
        highEl.textContent = String(currentWpm);
    }
}

function getRandomIndex(array) {
    return array[Math.floor(Math.random() * array.length)];
}

/**
 * Organizes raw string sentences based on selected drop-down game parameter profiles
 */
function assemblePromptText(selectedMode) {
    if (selectedMode === "words") {
        const wordCollection = [];
        for (let i = 0; i < 25; i++) {
            wordCollection.push(getRandomIndex(PROMPTS_MM).split(" ")[0] || "စာ");
        }
        return wordCollection.join(" ");
    }

    if (selectedMode === "mat") {
        const blockCollection = [];
        while (blockCollection.join(" ").length < 260) {
            blockCollection.push(getRandomIndex(MATS_MM));
        }
        return blockCollection.join(" ");
    }

    const standardCollection = [];
    const lengthLimit = selectedMode === "time-30" ? 130 : 230;
    while (standardCollection.join(" ").length < lengthLimit) {
        standardCollection.push(getRandomIndex(PROMPTS_MM));
    }
    return standardCollection.join(" ");
}

/**
 * Generates span elements within display box containers to reflect layout changes
 */
function renderInteractivePrompt() {
    promptEl.innerHTML = "";

    for (let i = 0; i < targetUnits.length; i++) {
        const span = document.createElement("span");
        span.textContent = targetUnits[i];

        if (i < typedUnits.length) {
            // Evaluates hidden normalized targets to guarantee matching metrics
            span.className = typedUnits[i] === targetUnits[i] ? "correct" : "incorrect";
        } else if (i === typedUnits.length) {
            span.className = "current";
        }

        promptEl.appendChild(span);
    }

    // Adjust scrolling view dynamically to protect tracking sightlines
    const activeUnit = promptEl.querySelector(".current");
    if (activeUnit) {
        activeUnit.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
}

/**
 * Compiles real-time metrics tracking calculation layers
 */
function recalculateLiveStats() {
    charsEl.textContent = typedUnits.length;

    let totalCorrectUnits = 0;
    for (let i = 0; i < typedUnits.length; i++) {
        if (typedUnits[i] === targetUnits[i]) {
            totalCorrectUnits++;
        }
    }

    const runningAccuracy = typedUnits.length ? Math.round((totalCorrectUnits / typedUnits.length) * 100) : 100;
    accEl.textContent = runningAccuracy;

    const runtimeElapsed = startTime ? (Date.now() - startTime) / 1000 : 0.0001;
    const minutesElapsed = runtimeElapsed / 60;

    let realTimeWpm = minutesElapsed > 0 ? Math.round((totalCorrectUnits / 5) / minutesElapsed) : 0;
    if (!isFinite(realTimeWpm) || realTimeWpm < 0) {
        realTimeWpm = 0;
    }

    wpmEl.textContent = realTimeWpm;

    // Checks validation breakpoints for fixed content targets
    const currentMode = modeSelect.value;
    if ((currentMode === "words" || currentMode === "mat") && typedUnits.length >= targetUnits.length) {
        finishSession();
    }
}

/**
 * Establishes pristine states to reset layout conditions safely
 */
function initializeSession() {
    clearInterval(timer);
    finished = false;
    startTime = null;
    typedEl.disabled = false;

    // Reset notification components
    finishBanner.classList.add("hidden");
    finishBanner.textContent = "";

    const activeMode = modeSelect.value;

    if (activeMode === "time-30" || activeMode === "time") {
        timeLeft = activeMode === "time-30" ? 30 : 60;
        timeEl.textContent = timeLeft;
    } else {
        timeEl.textContent = "—";
    }

    targetText = cleanText(assemblePromptText(activeMode));
    targetUnits = splitGraphemes(targetText);
    typedUnits = [];
    typedEl.value = "";

    renderInteractivePrompt();
    wpmEl.textContent = "0";
    accEl.textContent = "100";
    charsEl.textContent = "0";

    typedEl.focus();
}

function startActiveCountdown() {
    timer = setInterval(() => {
        timeLeft--;
        timeEl.textContent = timeLeft;

        recalculateLiveStats();

        if (timeLeft <= 0) {
            finishSession();
        }
    }, 1000);
}

/**
 * Restricts input tracking operations and wraps up score profiles smoothly
 */
function finishSession() {
    if (finished) return;
    finished = true;
    clearInterval(timer);

    if (modeSelect.value === "time" || modeSelect.value === "time-30") {
        timeEl.textContent = "0";
    }

    const totalWpmScore = parseInt(wpmEl.textContent, 10) || 0;
    const finalAccuracy = accEl.textContent;
    evaluateAndSaveHighScore(totalWpmScore);

    // Triggers custom message layouts directly inside panel surfaces
    finishBanner.textContent = `🎉 Great job! You finished with ${totalWpmScore} WPM and ${finalAccuracy}% Accuracy.`;
    finishBanner.classList.remove("hidden");

    typedEl.blur();
    typedEl.disabled = true;
}

// Core Typing Listener 
typedEl.addEventListener("input", (event) => {
    if (finished) return;

    if (!startTime) {
        startTime = Date.now();
        const trackingMode = modeSelect.value;
        if (trackingMode === "time" || trackingMode === "time-30") {
            startActiveCountdown();
        }
    }

    // Evaluates strings along standard shadow values to avoid modifying active keyboards mid-typing
    const activeRawValue = event.target.value;
    const runningCloneTrack = cleanText(activeRawValue);

    typedUnits = splitGraphemes(runningCloneTrack);

    renderInteractivePrompt();
    recalculateLiveStats();
});

// Event Binding Declarations
restartBtn.addEventListener("click", initializeSession);
modeSelect.addEventListener("change", initializeSession);

promptEl.addEventListener("click", () => {
    if (!finished) typedEl.focus();
});

donateBtn.addEventListener("click", (event) => {
    event.preventDefault();
    finishBanner.textContent = "☕ Thanks for wanting to support! You can easily link your local payment networks here.";
    finishBanner.classList.remove("hidden");
});

// Runtime Launch Callbacks
window.addEventListener("load", () => {
    highEl.textContent = String(loadHighScore());
    initializeSession();
});