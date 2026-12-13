const canvas =  document.querySelector("#scene");
const ctx = canvas.getContext("2d");
const keys = new Set();
let speed = 0;
const maxSpeed = 360;
const acceleration = 180;
const braking = 260;
const coasting = 45;
let distance = 0;
let score = 0;
const scoreDisplay = document.querySelector("#coin-counter");
const speedDisplay = document.querySelector("#speed-counter");
const crashMessage = document.querySelector("#crash-message");
const coinPositions = [450, 720, 1120, 1510, 1780, 2240, 2630, 2910, 3370, 3820];

const coins = coinPositions.map((x) => ({
    x,
    collected: false
}));

let nextCoinX = coinPositions[coinPositions.length - 1] + 300;
let lastTime = 0;
let carAngle = 0;
let chassisVelocityY = 0;
let wheelieAngle = 0;
let tippingOver = false;
let angularVelocity = 0;
let crashed = false;
let audioContext = null;
let engineOscillator = null;
let engineGain = null;

function getAudioContext() {
    const AudioContextType =
        window.AudioContext || window.webkitAudioContext;

    if (!AudioContextType) return null;

    if(!audioContext) {
        audioContext = new AudioContextType();
    }

    if (audioContext.state === "suspended") {
        audioContext.resume();
    }

    return audioContext;
}

function startEngineSound() {
    if (engineOscillator) return;

    const audio = getAudioContext();
    if (!audio) return;

    engineOscillator = audio.createOscillator();
    engineGain = audio.createGain();

    engineOscillator.type = "sawtooth";
    engineOscillator.frequency.setValueAtTime(
        80 + speed,
        audio.currentTime
    );
    engineGain.gain.setValueAtTime(0.001, audio.currentTime);
    engineGain.gain.linearRampToValueAtTime(0.025, audio.currentTime + 0.1);

    engineOscillator.connect(engineGain);
    engineGain.connect(audio.destination);
    engineOscillator.start();
}

function stopEngineSound() {
    if (!engineOscillator || !audioContext) return;

    const oscillator = engineOscillator;
    const gain = engineGain;
    const now = audioContext.currentTime;

    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0.001, now, 0.04);
    oscillator.stop(now + 0.2);

    engineOscillator = null;
    engineGain = null;
}

function playBrakeSound() {
    const audio = getAudioContext();
    if (!audio) return;

    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;

    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(240, now);
    oscillator.frequency.exponentialRampToValueAtTime(90, now + 0.18);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now+ 0.2);

    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.21);
}

function playCoinSound() {
    const audio = getAudioContext();
    if (!audio) return;

    [880, 1175].forEach((frequency, index) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const start = audio.currentTime + index * 0.08;

        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(frequency, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.07, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);

        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.19);
    });
}

function endRun() {
    if (crashed) return;

    crashed = true;
    speed = 0;
    crashMessage.style.display = "block";
}

function restartGame() {
    crashed= false;
    speed = 0;
    distance = 0;
    score = 0;
    carAngle = 0;
    chassisVelocityY = 0;
    nextCoinX = coinPositions[coinPositions.length - 1] + 300;
    angularVelocity = 0;
    wheelieAngle = 0;
    angularVelocity = 0;
    tippingOver = false;

    coins.splice(coinPositions.length);
    for (const coin of coins) {
        coin.collected = false;
    }

    scoreDisplay.textContent = "Coins🪙: 0";
    crashMessage.style.display = "none";
}
ctx.lineWidth = 3;

function draw(timestamp) {
    const deltaTime = lastTime === 0
        ? 0
        : Math.min((timestamp - lastTime) / 1000, 0.05);

    lastTime = timestamp;
    if (crashed) {
        requestAnimationFrame(draw);
        return;
    }

    if (keys.has("ArrowLeft")) {
        speed = Math.max(0, speed - braking * deltaTime);
    }else if (keys.has("ArrowRight")) {
        speed = Math.min(maxSpeed, speed + acceleration * deltaTime);
    } else {
        speed = Math.max(0, speed - coasting * deltaTime);
    }

    if (engineOscillator && audioContext) {
        engineOscillator.frequency.setTargetAtTime(
            80 + speed,
            audioContext.currentTime,
            0.06
        );
    }

    distance += speed * deltaTime;
    speedDisplay.textContent = "Speed🏎️: "+ Math.round(speed);

    const width = window.innerWidth;
    const height = window.innerHeight;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    
    const scale = Math.max(0.65, Math.min(1.2, Math.min(width / 900, height/ 600)));
    const carX = width * 0.4;
    const groundY = (x) => {
        const worldX = distance + x - carX;

        return (
            height * 0.75 +
            Math.sin(worldX * 0.005) * height * 0.045 +
            Math.sin(worldX * 0.012 + 1.4) * height * 0.018
        );
    };

    const rearWheelX = carX -34 * scale;
    const frontWheelX = carX + 38 * scale;

    const rearGroundY = groundY(rearWheelX);
    const frontGroundY = groundY(frontWheelX);

    const targetWheelY =
        (rearGroundY + frontGroundY) / 2-13 * scale;

    const slopeAngle = Math.atan2(
        frontGroundY - rearGroundY,
        frontWheelX - rearWheelX
    );

    const wheelY = rearGroundY - 13 * scale;
    const speedRatio = Math.min(1, speed / maxSpeed);

    if (!tippingOver) {
        let angularAcceleration;

        if (keys.has("ArrowRight") && speed > 0) {
            angularAcceleration = -0.9 * speedRatio;
        } else if (keys.has("ArrowLeft")) {
            angularAcceleration = wheelieAngle < 0 ? 1.5 : -wheelieAngle * 3;
        } else {
            angularAcceleration = -wheelieAngle * 2.5;
        }

        angularVelocity += angularAcceleration * deltaTime;
        angularVelocity *= Math.exp(-1.8 * deltaTime);
        wheelieAngle += angularVelocity * deltaTime;

        if (wheelieAngle <= -Math.PI / 2) {
            tippingOver = true;
            angularVelocity = Math.min(angularVelocity, -0.2);
        }
    }else {
        angularVelocity -= 1.5 * deltaTime;
        wheelieAngle += angularVelocity * deltaTime;
    }
    carAngle = slopeAngle + wheelieAngle;

    const headOffsetX = carX - 3 * scale - rearWheelX;
    const headOffsetY = -55 * scale;
    const headX =
        rearWheelX + headOffsetX * Math.cos(carAngle) -
        headOffsetY * Math.sin(carAngle);
    const headY =
        wheelY + headOffsetX * Math.sin(carAngle) +
        headOffsetY * Math.cos(carAngle);

    if (headY + 10 * scale >= groundY(headX)) {
        endRun();
    }
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#10142c");
    sky.addColorStop(0.55, "#292044");
    sky.addColorStop(1, "#10152b");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(
        width * 0.72, height * 0.3, 5,
        width * 0.72, height * 0.3, height * 0.42
    );
    glow.addColorStop(0, "rgba(255, 75, 135, 0.24)");
    glow.addColorStop(1,  "rgba(255, 75, 135, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#ffb8d2";
    for (let i = 0; i < 32; i++) {
        const x = (i * 137 + 41) % width;
        const y = (i * 83+ 29) % Math.max(1, height * 0.56);
        ctx.globalAlpha = 0.35 + (i % 4) * 0.12;
        ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;

    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x+=8) {
        ctx.lineTo(x, groundY(x) + 35 * scale);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = "#202c55";
    ctx.fill();

    ctx.beginPath();
    for (let x=0; x <= width; x+= 8) {
        const y = groundY(x);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fillStyle = "#10182d";
    ctx.fill();

    ctx.beginPath();
    for (let x = 0; x <= width; x+= 8) {
        const y = groundY(x);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "#6386ff";
    ctx.lineWidth = 3;
    ctx.stroke();

    while (nextCoinX < distance + width - carX + 400) {
        coins.push({
            x: nextCoinX,
            collected: false
        });

        nextCoinX += 260 + Math.random() * 300;
    }

    for (const coin of coins) {
        const coinX = coin.x - distance + carX;
        const coinY = groundY(coinX) - 55;

        if (!coin.collected && Math.abs(coin.x - distance) < 28) {
            coin.collected = true;
            score++;
            playCoinSound();
            scoreDisplay.textContent = "Coins🪙: " + score;
        }

        if (coin.collected || coinX < -20 || coinX > width + 20) {
            continue;
        }
        ctx.beginPath();
        ctx.arc(coinX, coinY, 12, 0, Math.PI * 2);
        ctx.fillStyle = "#ffd166";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#fff0a6";
        ctx.stroke();
    }

    ctx.save();
    ctx.translate(rearWheelX, wheelY);
    ctx.rotate(carAngle);
    ctx.translate(-rearWheelX, -wheelY);

    for (const wheelX of [rearWheelX, frontWheelX]) {
        ctx.beginPath();
        ctx.arc(wheelX, wheelY, 13 * scale, 0, Math.PI * 2);
        ctx.fillStyle = "#090b16";
        ctx.fill();
        ctx.lineWidth = 4 * scale;
        ctx.strokeStyle = "#ff5b83";
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(wheelX, wheelY, 4 * scale, 0, Math.PI * 2);
        ctx.fillStyle = "#78a0ff";
        ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(carX - 61 * scale, wheelY - 18 * scale);
    ctx.lineTo(carX - 42 * scale, wheelY - 34 * scale);
    ctx.lineTo(carX + 25 * scale, wheelY - 34* scale);
    ctx.lineTo(carX + 53 * scale, wheelY - 18 * scale);
    ctx.lineTo(carX + 57 * scale, wheelY + 10 * scale);
    ctx.lineTo(carX -58 * scale, wheelY - 10 * scale);
    ctx.closePath();
    ctx.fillStyle = "#ed3f70";
    ctx.fill();

    ctx.fillStyle = "#ff91b2";
    ctx.fillRect(carX - 28 * scale, wheelY - 25 * scale, 32 * scale, 15 * scale);

    ctx.fillStyle = "#ffd1df";
    ctx.fillRect(carX - 28 * scale, wheelY - 25 * scale, 9 * scale, 5 * scale);

    ctx.lineCap ="round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    ctx.arc(carX - 3 * scale, wheelY - 55 * scale, 10 * scale, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd3bd";
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(carX - 3 * scale, wheelY - 44 * scale);
  ctx.lineTo(carX - 7 * scale, wheelY - 25 * scale);
  ctx.lineTo(carX + 12 * scale, wheelY - 16 * scale);
  ctx.moveTo(carX - 6 * scale, wheelY - 25 * scale);
  ctx.lineTo(carX - 24 * scale, wheelY - 17 * scale);
  ctx.strokeStyle = "#68a0ff";
  ctx.lineWidth = 9 * scale;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(carX - 2 * scale, wheelY - 38 * scale);
  ctx.lineTo(carX + 18 * scale, wheelY - 30 * scale);
  ctx.strokeStyle = "#ffd3bd";
  ctx.lineWidth = 6 * scale;
  ctx.stroke();
  ctx.restore();

  requestAnimationFrame(draw);
}

window.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() === "r" && crashed) {
        restartGame();
        return;
    }

    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;

    event.preventDefault();

    const alreadyDown = keys.has(event.key);
    keys.add(event.key);

    if (alreadyDown) return;

    if (event.key === "ArrowRight" && !keys.has("ArrowLeft")) {
        startEngineSound();
    }

    if (event.key === "ArrowLeft") {
        stopEngineSound();
        playBrakeSound();
    }
});

window.addEventListener("keyup", (event) => {
    keys.delete(event.key);

    if (event.key==="ArrowRight") {
        stopEngineSound();
    }

    if (event.key === "ArrowLeft" && keys.has ("ArrowRight")) {
        startEngineSound();
    }
});

window.addEventListener("blur", () => {
    keys.clear();
    stopEngineSound();
});

requestAnimationFrame(draw);