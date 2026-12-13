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
const gameOverScreen = document.querySelector("#game-over");
const restartButton = document.querySelector("#restart-button");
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
    stopEngineSound();
    gameOverScreen.hidden = false;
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
    gameOverScreen.hidden = true;
}
restartButton.addEventListener("click", restartGame);
ctx.lineWidth = 3;

const BIOMES = ["hills", "bridge", "snow", "rock"];
const BIOME_LENGTH = 1800;

function terrainTypeAt(worldX) {
    const section = Math.floor(worldX / BIOME_LENGTH);
    const index = ((section % BIOMES.length) + BIOMES.length) % BIOMES.length;
    return BIOMES[index];
}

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
        const type = terrainTypeAt(worldX);
        const sectionX = ((worldX % BIOME_LENGTH) + BIOME_LENGTH) % BIOME_LENGTH;
        const edgeFade = Math.max(
            0,
            Math.min(1, sectionX / 220, (BIOME_LENGTH - sectionX) / 220)
        );

        let y =
            height * 0.75 +
            Math.sin(worldX * 0.005) * height * 0.045 +
            Math.sin(worldX * 0.012 + 1.4) * height * 0.018;

        if (type === "bridge") {
            y += (height *  0.73 - y) * edgeFade;
        } else if (type === "snow") {
            y += Math.sin(worldX * 0.018) * height * 0.006 * edgeFade;
        }else if (type === "rock") {
            y += Math.sin(worldX * 0.03) * height * 0.012 * edgeFade;
        }

        return y;
    };

    const rearWheelX = carX -55 * scale;
    const frontWheelX = carX + 70 * scale;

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
    sky.addColorStop(0, "#75d5f5");
    sky.addColorStop(1, "#e2f8ff");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const mountainOffset = (distance * 0.12) % 360;
    for (let x = -360 - mountainOffset; x < width + 360; x += 360) {
        ctx.beginPath();
        ctx.moveTo(x, height * 0.76);
        ctx.lineTo(x + 150, height * 0.38);
        ctx.lineTo(x + 300, height * 0.76);
        ctx.closePath();
        ctx.fillStyle = "#9bd8ce";
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(x + 130, height * 0.76);
        ctx.lineTo(x + 250, height * 0.48);
        ctx.lineTo(x + 390, height * 0.76);
        ctx.closePath();
        ctx.fillStyle = "#b4e5d9";
        ctx.fill();
    }

    const cloudOffset = (distance *0.05) % 260;
    for (let x = -260 - cloudOffset; x < width + 260; x += 260) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
        ctx.beginPath();
        ctx.ellipse(x + 45, height * 0.22, 32, 13, 0, 0, Math.PI * 2);
        ctx.ellipse(x + 72, height *0.2, 25, 17, 0,0, Math.PI * 2);
        ctx.ellipse(x + 98, height * 0.22, 30, 12, 0, 0, Math.PI * 2);
        ctx.fill();
    }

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
    ctx.fillStyle = "#76513b";
    ctx.fill();

    for (let x = 0; x < width; x += 8) {
        const endX = Math.min(width, x + 8);
        const type = terrainTypeAt(distance + x - carX);

        ctx.beginPath();
        ctx.moveTo(x, groundY(x));
        ctx.lineTo(endX, groundY(endX));
        ctx.lineWidth = 6;
        ctx.strokeStyle =
            type === "snow" ? "#f2fbff" :
            type === "rock" ? "#89939e" :
            type === "bridge" ? "#b77743" :
            "#65bd52";
        ctx.stroke();
    }

    for (let x = 0; x < width; x += 24) {
        if (terrainTypeAt(distance + x - carX) === "bridge") {
            const y = groundY(x);
            ctx.fillStyle = "#9b5b36";
            ctx.fillRect(x, y + 2, 24, 14);
            ctx.strokeStyle = "#d4945d";
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y + 2, 24, 14);
        }
    }

    while (nextCoinX < distance + width - carX + 400) {
        coins.push({
            x: nextCoinX,
            collected: false
        });

        nextCoinX += 260 + Math.random() * 300;
    }

    for (const coin of coins) {
        const coinX = coin.x - distance + carX;
        const coinType = terrainTypeAt(coin.x);
        const coinY =
        groundY(coinX) -
        (coinType === "bridge" ? 75 : 65) +
        Math.sin(coin.x * 0.013) * 10;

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

    ctx.beginPath();
    ctx.moveTo(carX - 84 * scale, wheelY - 16 * scale);
    ctx. lineTo(carX - 92 * scale, wheelY - 34 * scale);
    ctx. lineTo(carX - 78 * scale, wheelY - 48 * scale);
    ctx. lineTo(carX - 52 * scale, wheelY - 52 * scale);
    ctx. lineTo(carX - 38 * scale, wheelY - 69 * scale);
    ctx.quadraticCurveTo(
        carX - 34 * scale, wheelY - 75 * scale,
        carX - 22 * scale, wheelY - 76 * scale
    );
    ctx.lineTo(carX + 12 * scale, wheelY - 75 * scale);
    ctx.quadraticCurveTo(
        carX + 27 * scale, wheelY - 74 * scale,
        carX + 37 * scale, wheelY - 62 * scale
    );
    ctx.lineTo(carX + 49 * scale, wheelY - 52 * scale);
    ctx.lineTo(carX + 76 * scale, wheelY - 47 * scale);
    ctx.quadraticCurveTo(
        carX + 96 * scale, wheelY - 43 * scale,
        carX + 106 * scale, wheelY - 31 * scale
    );
    ctx.lineTo(carX + 113 * scale, wheelY - 17 * scale);
    ctx.lineTo(carX + 108 * scale, wheelY - 10 * scale);
    ctx.lineTo(carX - 76 * scale, wheelY - 10 * scale);
    ctx.quadraticCurveTo(
        carX - 83 * scale, wheelY - 10 * scale,
        carX - 84 * scale, wheelY - 16 * scale
    );
    ctx.closePath();
    ctx.fillStyle = "#ffb900";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(carX - 34 * scale, wheelY - 66 * scale);
    ctx.lineTo(carX - 20 * scale, wheelY - 71 * scale);
    ctx.lineTo(carX + 5 * scale, wheelY - 70 * scale);
    ctx.lineTo(carX + 5 * scale, wheelY - 54 * scale);
    ctx.lineTo(carX - 47 * scale, wheelY - 54 * scale);
    ctx.closePath();
    ctx.fillStyle = "#171824";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(carX + 10 * scale, wheelY - 70 * scale);
    ctx.lineTo(carX + 22 * scale, wheelY - 66 * scale);
    ctx.lineTo(carX + 41 * scale, wheelY - 54 * scale);
    ctx.lineTo(carX + 10 * scale, wheelY - 54 * scale);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(carX + 7 * scale, wheelY - 71 * scale);
    ctx.lineTo(carX + 8 * scale, wheelY - 52 * scale);
    ctx.moveTo(carX - 5 * scale, wheelY - 51 * scale);
    ctx.lineTo(carX + 8 * scale, wheelY - 17 * scale);
    ctx.strokeStyle = "#d88c00";
    ctx.lineWidth = 2 * scale;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(carX - 73 * scale, wheelY - 44 * scale);
    ctx.lineTo(carX - 40 * scale, wheelY - 47 * scale);
    ctx.lineTo(carX + 44 * scale, wheelY - 47 * scale);
    ctx.strokeStyle = "#ffe06a";
    ctx.lineWidth = 3 * scale;
    ctx.stroke();

    ctx.fillStyle = "#f43f5e";
    ctx.fillRect(carX - 84 * scale, wheelY - 39 * scale, 5 * scale, 12 * scale);

    ctx.fillStyle = "#fff2a6"
    ctx.fillRect(carX + 101 * scale, wheelY - 27 * scale, 7 * scale, 4 * scale);

    for (const wheelX of [rearWheelX, frontWheelX]) {
        ctx.beginPath();
        ctx.arc(wheelX, wheelY, 14 * scale, 0, Math.PI * 2);
        ctx.fillStyle = "#20212a";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(wheelX, wheelY, 9 * scale, 0, Math.PI * 2);
        ctx.fillStyle = "#e8edf5";
        ctx.fill();

        ctx.strokeStyle = "#555b68";
        ctx.lineWidth = 2 * scale;

        for (let spoke = 0; spoke < 8; spoke++) {
            const angle = spoke * Math.PI / 4;

            ctx.beginPath();
            ctx.moveTo(
                wheelX + Math.cos(angle) * 2 * scale,
                wheelY + Math.sin(angle) * 2 * scale
            );
            ctx.lineTo(
                wheelX + Math.cos(angle) * 8 * scale,
                wheelY + Math.sin(angle) * 8 * scale
            );
            ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(wheelX, wheelY, 2.5 * scale, 0, Math.PI * 2);
        ctx.fillStyle = "#343843";
        ctx.fill();
    }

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