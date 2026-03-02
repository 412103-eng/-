/**
 * 強大的 Web Audio API 音效合成器
 * 不使用 mp3，直接用程式碼產生「史萊姆肉球聲」與「貓咪呼嚕聲」
 */
class AudioEngine {
    constructor() {
        this.ctx = null;
        this.purrNodes = null;
    }

    // 初始化音效環境 (必須在使用者互動後觸發)
    init() {
        if (!this.ctx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.ctx = new AudioContext();
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    /**
     * 播放「史萊姆/肉球按壓聲」
     * 原理：正弦波快速滑音 (Frequency Sweep)
     */
    playSquish() {
        this.init();
        const t = this.ctx.currentTime;
        
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        // 頻率：從 800Hz 快速滑落到 100Hz (啾~)
        osc.frequency.setValueAtTime(800, t);
        osc.frequency.exponentialRampToValueAtTime(100, t + 0.15);

        // 音量包絡：快速開始，快速結束
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.6, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);

        osc.start(t);
        osc.stop(t + 0.16);
    }

    /**
     * 開關「貓咪呼嚕聲」
     * 原理：白雜訊 (White Noise) + 低通濾波 (Lowpass) + LFO 調變
     */
    togglePurr(enable) {
        this.init();

        if (enable && !this.purrNodes) {
            // 1. 產生 2 秒的白雜訊緩衝區 (White Noise Buffer)
            const bufferSize = this.ctx.sampleRate * 2;
            const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
            const data = buffer.getChannelData(0);
            
            for (let i = 0; i < bufferSize; i++) {
                data[i] = Math.random() * 2 - 1;
            }

            // 2. 雜訊源
            const noise = this.ctx.createBufferSource();
            noise.buffer = buffer;
            noise.loop = true;

            // 3. 濾波器：只保留極低頻，讓聲音變得悶悶的
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = 200;

            // 4. LFO：控制呼嚕的節奏 (25Hz 的震動感)
            const lfo = this.ctx.createOscillator();
            lfo.frequency.value = 25; 

            // 5. 調變強度：LFO 控制 Filter 的頻率變化
            const lfoGain = this.ctx.createGain();
            lfoGain.gain.value = 500; // 震動幅度

            // 6. 主音量
            const masterGain = this.ctx.createGain();
            masterGain.gain.value = 0.5;

            // 連接線路
            lfo.connect(lfoGain);
            lfoGain.connect(filter.frequency); // 調變濾波器頻率
            
            noise.connect(filter);
            filter.connect(masterGain);
            masterGain.connect(this.ctx.destination);

            noise.start();
            lfo.start();

            this.purrNodes = { noise, lfo, masterGain };

        } else if (!enable && this.purrNodes) {
            // 關閉聲音 (淡出)
            const t = this.ctx.currentTime;
            this.purrNodes.masterGain.gain.setTargetAtTime(0, t, 0.1);
            
            setTimeout(() => {
                if (this.purrNodes) {
                    this.purrNodes.noise.stop();
                    this.purrNodes.lfo.stop();
                    this.purrNodes = null;
                }
            }, 200);
        }
    }
}

// --- 應用程式邏輯 ---

// 1. 語言設定
const i18n = {
    "zh-TW": { hello: "你好，世界", status: "系統呼嚕中...", btn: "摸摸肉球", soundOn: "聲音: 開", soundOff: "聲音: 關" },
    "en": { hello: "Hello World", status: "Purring softly...", btn: "Pet the Cat", soundOn: "Sound: ON", soundOff: "Sound: OFF" },
    "jp": { hello: "こんにちは、世界", status: "猫はゴロゴロ中...", btn: "肉球をプニプニ", soundOn: "音声: オン", soundOff: "音声: オフ" },
    "meow": { hello: "Meow Meow!", status: "Purr Purr Purr...", btn: "Mrow?", soundOn: "Meow: ON", soundOff: "Meow: OFF" }
};

// 2. 狀態管理
const state = {
    lang: 'zh-TW',
    count: parseInt(localStorage.getItem('loveCount') || 0),
    soundOn: false
};

const audio = new AudioEngine();

// 3. DOM 元素
const ui = {
    img: document.getElementById('cat-img'),
    loader: document.getElementById('loader'),
    greeting: document.getElementById('greeting'),
    status: document.getElementById('status'),
    count: document.getElementById('love-count'),
    petBtn: document.getElementById('pet-btn'),
    newCatBtn: document.getElementById('new-cat-btn'),
    soundBtn: document.getElementById('sound-btn'),
    soundLabel: document.querySelector('.label'),
    soundIcon: document.querySelector('.icon'),
    langSelect: document.getElementById('lang-select')
};

// 4. 功能：更新介面
function updateUI() {
    const text = i18n[state.lang];
    ui.greeting.textContent = text.hello;
    ui.status.textContent = text.status;
    ui.petBtn.textContent = text.btn;
    ui.count.textContent = state.count;

    ui.soundLabel.textContent = state.soundOn ? text.soundOn : text.soundOff;
    ui.soundIcon.textContent = state.soundOn ? "🔊" : "🔇";
    
    // CSS class 切換 (控制按鈕顏色與呼吸動畫)
    if (state.soundOn) {
        ui.soundBtn.classList.add('active');
        document.body.classList.add('is-purring');
    } else {
        ui.soundBtn.classList.remove('active');
        document.body.classList.remove('is-purring');
    }
}

// 5. 功能：載入隨機貓咪 (包含錯誤處理)
async function fetchCat() {
    ui.img.classList.remove('loaded');
    ui.loader.style.display = 'block';

    try {
        // 加上時間戳記防止快取
        const res = await fetch(`https://cataas.com/cat?json=true&t=${Date.now()}`);
        if (!res.ok) throw new Error('Network error');
        
        const data = await res.json();
        const imgUrl = `https://cataas.com/cat/${data._id}`;

        // 預載入圖片
        const tempImg = new Image();
        tempImg.src = imgUrl;
        tempImg.onload = () => {
            ui.img.src = imgUrl;
            ui.img.classList.add('loaded');
            ui.loader.style.display = 'none';
        };

    } catch (error) {
        console.warn("API Error, using fallback.", error);
        // 備用圖片 (Unsplash)
        ui.img.src = "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=400";
        ui.img.classList.add('loaded');
        ui.loader.style.display = 'none';
    }
}

// 6. 事件監聽

// 摸摸按鈕
ui.petBtn.addEventListener('click', () => {
    state.count++;
    localStorage.setItem('loveCount', state.count);
    updateUI();
    
    // 只有聲音開啟時才播放音效
    if (state.soundOn) audio.playSquish();
});

// 聲音開關
ui.soundBtn.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    audio.togglePurr(state.soundOn);
    updateUI();
});

// 換貓咪
ui.newCatBtn.addEventListener('click', fetchCat);

// 語言切換
ui.langSelect.addEventListener('change', (e) => {
    state.lang = e.target.value;
    updateUI();
});

// 初始化
updateUI();
fetchCat();