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
let chassisY = null;
let chassisVelocityY = 0;
let airborne = false;
let previousSlope = 0;
let airborneVelocity = 0;
let angularVelocity = 0;
let crashed = false;

function restartGame() {
    crashed= false;
    speed = 0;
    distance = 0;
    score = 0;
    carAngle = 0;
    chassisY = null;
    chassisVelocityY = 0;
    nextCoinX = coinPositions[coinPositions.length - 1] + 300;
    angularVelocity = 0;
    airborne = false;
    airborneVelocity = 0;
    previousSlope = 0;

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

    const reachedCrest =
        previousSlope < 0 &&
        slopeAngle >= 0 &&
        speed >= 300;
    if (!airborne && reachedCrest) {
        airborne = true;
        airborneVelocity = -Math.min(180, speed * 0.45);
    }

    previousSlope = slopeAngle;

    if (chassisY === null) {
        chassisY = targetWheelY;
    }

    if (airborne) {
        airborneVelocity += 900 * deltaTime;
        chassisY += airborneVelocity * deltaTime;

        if (chassisY >= targetWheelY) {
            chassisY = targetWheelY;
            airborne = false;
            angularVelocity = 0;
            airborneVelocity = 0;
            chassisVelocityY = 0;
        }

    } else {
        const springRestY = targetWheelY - 900 / 80;
        const verticalAcceleration =
            900 +
            (springRestY - chassisY) * 80 -
            chassisVelocityY * 10;

        chassisVelocityY += verticalAcceleration * deltaTime;
        chassisY += chassisVelocityY * deltaTime;
    }

    const wheelY = chassisY;

    if (airborne) {
        const targetAngularVelocity = keys.has("ArrowRight")
            ? -0.8
            : keys.has("ArrowLeft")
                ? 0.8
                : 0;

            angularVelocity +=
                (targetAngularVelocity - angularVelocity) *
                Math.min(1, deltaTime * 4);

            carAngle += angularVelocity * deltaTime;
    } else {
        angularVelocity = 0;
        carAngle +=
            (slopeAngle - carAngle) * Math.min(1, deltaTime * 4);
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
    ctx.translate(carX, wheelY);
    ctx.rotate(carAngle);
    ctx.translate(-carX, -wheelY);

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
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        keys.add(event.key);
    }
});

window.addEventListener("keyup", (event) => {
    keys.delete(event.key);
});

window.addEventListener("blur", () => keys.clear());

requestAnimationFrame(draw);