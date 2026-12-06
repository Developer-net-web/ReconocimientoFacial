
"use strict";

//#region SMART ADMIN - RECONOCIMIENTO FACIAL

//#region Imports / Selectors

const UI = {
    video: document.getElementById("video"),
    image: document.getElementById("imagePreview"),
    overlay: document.getElementById("overlay"),
    status: document.getElementById("status"),
    btnStart: document.getElementById("btnStart"),
    btnStop: document.getElementById("btnStop"),
    fileInput: document.getElementById("fileInput"),
    gesture: document.getElementById("gesture"),
    emotion: document.getElementById("emotion"),
    bbox: document.getElementById("bbox"),
    landmarks: document.getElementById("landmarks"),
    ageGender: document.getElementById("ageGender"),
    loader: document.getElementById("loader"),
    placeholder: document.getElementById("mediaPlaceholder")
};

const MODEL_URL = "https://cdn.jsdelivr.net/gh/cgarciagl/face-api.js@0.22.2/weights";

const THRESHOLDS = Object.freeze({
    SMILE: 0.7,
    MOUTH_OPEN: 0.32,
    EYE_CLOSED: 0.19
});

const EMOTION_ES = Object.freeze({
    neutral: "Neutral",
    happy: "Feliz",
    sad: "Triste",
    angry: "Enojado",
    fearful: "Temeroso",
    disgusted: "Disgustado",
    surprised: "Sorprendido"
});

//#endregion

//#region Variables

let ctx = null;
let currentMode = "idle";
let detectLoopHandle = null;
let detectionRunning = false;
let modeVersion = 0;

//#endregion

//#region Eventos

UI.btnStart.addEventListener("click", startCameraMode);

UI.btnStop?.addEventListener("click", stopCameraMode);

UI.fileInput.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    await startImageMode(file);

    // Permite volver a seleccionar la misma imagen.
    UI.fileInput.value = "";
});

//#endregion

//#region Carga de modelos

async function loadModels() {
    setStatus("Cargando modelos de inteligencia artificial...", "loading");

    await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        faceapi.nets.ageGenderNet.loadFromUri(MODEL_URL),
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL)
    ]);

    setStatus("Modelos cargados correctamente", "ready");
}

//#endregion

//#region Funciones de interfaz

function setStatus(message, state = "loading") {
    UI.status.textContent = message;

    const container = UI.status.closest(".model-status");

    if (container) {
        container.dataset.state = state;
    }
}

function showLoader() {
    UI.loader.style.display = "flex";
}

function hideLoader() {
    UI.loader.style.display = "none";
}

function showPlaceholder() {
    if (UI.placeholder) {
        UI.placeholder.style.display = "flex";
    }
}

function hidePlaceholder() {
    if (UI.placeholder) {
        UI.placeholder.style.display = "none";
    }
}

function showEmptyResults(message = "Esperando detección...") {
    UI.gesture.textContent = message;
    UI.emotion.textContent = "—";
    UI.ageGender.textContent = "—";
    UI.bbox.textContent = "—";
    UI.landmarks.textContent = "—";
}

function resetUI() {
    clearOverlay();
    showEmptyResults();
}

function setAnalysisEmpty(message = "No se detectaron rostros") {
    showEmptyResults(message);
}

//#endregion

//#region Funciones auxiliares

function formatAgeGenderES(age, gender, probability) {
    if (age == null || gender == null) return "";

    const genderES = gender === "male" ? "Hombre" : "Mujer";
    const estimatedAge = Math.round(age);
    const confidence = typeof probability === "number"
        ? ` (${probability.toFixed(2)})`
        : "";

    return `${genderES} ~${estimatedAge} años${confidence}`;
}

function fitCanvasTo(element) {
    UI.overlay.width = element.videoWidth ||
        element.naturalWidth ||
        element.clientWidth;

    UI.overlay.height = element.videoHeight ||
        element.naturalHeight ||
        element.clientHeight;

    ctx = UI.overlay.getContext("2d");
}

function clearOverlay() {
    if (!ctx) return;

    ctx.clearRect(0, 0, UI.overlay.width, UI.overlay.height);
}

function tinyOptions({ size = 416, score = 0.5 } = {}) {
    return new faceapi.TinyFaceDetectorOptions({
        inputSize: size,
        scoreThreshold: score
    });
}

function ssdOptions({ minConfidence = 0.2, maxResults = 50 } = {}) {
    return new faceapi.SsdMobilenetv1Options({
        minConfidence,
        maxResults
    });
}

function sortDetectionsTopLeft(detections) {
    const rowHeight = 40;

    return detections.slice().sort((a, b) => {
        const ay = a.detection.box.y;
        const by = b.detection.box.y;

        if (Math.abs(ay - by) > rowHeight) {
            return ay - by;
        }

        return a.detection.box.x - b.detection.box.x;
    });
}

//#endregion

//#region Funciones de análisis facial

function eyeAspectRatio(points) {
    const distance = (a, b) => Math.hypot(
        a.x - b.x,
        a.y - b.y
    );

    return (
        distance(points[1], points[5]) +
        distance(points[2], points[4])
    ) / (2 * distance(points[0], points[3]));
}

function mouthOpenRatio(mouthPoints) {
    const distance = (a, b) => Math.hypot(
        a.x - b.x,
        a.y - b.y
    );

    const vertical = distance(mouthPoints[14], mouthPoints[18]);
    const horizontal = distance(mouthPoints[12], mouthPoints[16]);

    return horizontal ? vertical / horizontal : 0;
}

function inferGesture(landmarks, expressions) {
    const leftEye = [36, 37, 38, 39, 40, 41].map(i => landmarks[i]);
    const rightEye = [42, 43, 44, 45, 46, 47].map(i => landmarks[i]);
    const mouth = Array.from({ length: 20 }, (_, i) => landmarks[i + 48]);

    const leftEAR = eyeAspectRatio(leftEye);
    const rightEAR = eyeAspectRatio(rightEye);
    const mouthRatio = mouthOpenRatio(mouth);

    const smiling = (expressions.happy ?? 0) >= THRESHOLDS.SMILE;
    const leftClosed = leftEAR < THRESHOLDS.EYE_CLOSED;
    const rightClosed = rightEAR < THRESHOLDS.EYE_CLOSED;
    const mouthOpen = mouthRatio > THRESHOLDS.MOUTH_OPEN;

    if (smiling && !leftClosed && !rightClosed) return "😊 Sonrisa";
    if (leftClosed && !rightClosed) return "😉 Guiño (ojo izquierdo)";
    if (rightClosed && !leftClosed) return "😉 Guiño (ojo derecho)";
    if (mouthOpen) return "😮 Boca abierta";
    if (leftClosed && rightClosed) return "😴 Ojos cerrados";

    return "—";
}

function dominantEmotionES(expressions) {
    const entries = Object.entries(expressions ?? {});

    if (!entries.length) return "—";

    const [emotion, probability] = entries.reduce(
        (previous, current) => current[1] > previous[1] ? current : previous
    );

    const label = EMOTION_ES[emotion] ?? emotion;

    return `${label} (${probability.toFixed(2)})`;
}

//#endregion

//#region Funciones de dibujo

function drawFaceCountBadge(count) {
    const text = `${count} rostro${count === 1 ? "" : "s"}`;

    ctx.font = "13px system-ui";

    const width = Math.max(90, ctx.measureText(text).width + 14);
    const height = 22;

    ctx.fillStyle = "#0b0f12cc";
    ctx.fillRect(10, 10, width, height);

    ctx.fillStyle = "#e5e7eb";
    ctx.fillText(text, 17, 25);
}

function drawDetection(detection, extraLines = [], indexLabel = null) {
    const { x, y, width, height } = detection.detection.box;

    // Bounding box
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#72c6ff";
    ctx.strokeRect(x, y, width, height);

    // Índice del rostro
    if (indexLabel !== null) {
        const badge = `#${indexLabel}`;

        ctx.font = "12px system-ui";

        const badgeWidth = Math.max(22, ctx.measureText(badge).width + 10);

        ctx.fillStyle = "#0b0f12cc";
        ctx.fillRect(x, Math.max(0, y - 40), badgeWidth, 18);

        ctx.fillStyle = "#e5e7eb";
        ctx.fillText(badge, x + 5, Math.max(13, y - 27));
    }

    // Landmarks
    ctx.fillStyle = "#ffe082";

    detection.landmarks.positions.forEach(point => {
        ctx.beginPath();
        ctx.arc(point.x, point.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
    });

    // Etiquetas
    const lines = ["face-api.js", ...extraLines.filter(Boolean)];

    ctx.font = "12px system-ui";

    lines.forEach((text, index) => {
        const labelY = Math.max(0, y - 22 - (index * 18));

        ctx.fillStyle = "#0b0f12cc";
        ctx.fillRect(
            x,
            labelY,
            Math.max(160, ctx.measureText(text).width + 12),
            18
        );

        ctx.fillStyle = "#e5e7eb";
        ctx.fillText(text, x + 6, labelY + 13);
    });
}

//#endregion

//#region Panel de resultados

function updateSidebarSingle(result) {
    const { x, y, width, height } = result.detection.box;

    UI.bbox.textContent = JSON.stringify({
        x: Math.round(x),
        y: Math.round(y),
        w: Math.round(width),
        h: Math.round(height)
    }, null, 2);

    const points = result.landmarks.positions
        .slice(0, 10)
        .map(point => ({
            x: Math.round(point.x),
            y: Math.round(point.y)
        }));

    UI.landmarks.textContent = JSON.stringify(points, null, 2);

    UI.gesture.textContent = inferGesture(
        result.landmarks.positions,
        result.expressions
    );

    UI.emotion.textContent = dominantEmotionES(result.expressions);

    UI.ageGender.textContent = formatAgeGenderES(
        result.age,
        result.gender,
        result.genderProbability
    );
}

//#endregion

//#region Funciones de cámara

async function startCameraMode() {
    const version = ++modeVersion;

    try {
        stopDetectionLoop();
        stopCamera();

        resetUI();
        hidePlaceholder();

        UI.image.style.display = "none";
        UI.video.style.display = "block";
        UI.video.style.objectFit = "contain";

        UI.btnStart.disabled = true;
        if (UI.btnStop) UI.btnStop.disabled = true;

        setStatus("Solicitando acceso a la cámara...", "loading");

        if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error("El navegador no permite acceder a la cámara en este contexto.");
        }

        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: "user",
                width: { ideal: 1280 },
                height: { ideal: 720 }
            },
            audio: false
        });

        if (version !== modeVersion) {
            stream.getTracks().forEach(track => track.stop());
            return;
        }

        UI.video.srcObject = stream;

        await UI.video.play();

        if (version !== modeVersion) return;

        fitCanvasTo(UI.video);

        currentMode = "camera";

        UI.btnStart.disabled = true;
        if (UI.btnStop) UI.btnStop.disabled = false;

        setStatus("Cámara activa · Analizando rostros", "ready");

        detectLoop(version);

    } catch (error) {
        if (version !== modeVersion) return;

        stopCamera();

        currentMode = "idle";

        UI.btnStart.disabled = false;
        if (UI.btnStop) UI.btnStop.disabled = true;

        showPlaceholder();

        setStatus("No se pudo acceder a la cámara", "error");

        console.error("Error al iniciar la cámara:", error);
    }
}

function stopCamera() {
    const stream = UI.video.srcObject;

    if (stream?.getTracks) {
        stream.getTracks().forEach(track => track.stop());
    }

    UI.video.srcObject = null;
}

function stopDetectionLoop() {
    if (detectLoopHandle !== null) {
        cancelAnimationFrame(detectLoopHandle);
        detectLoopHandle = null;
    }

    detectionRunning = false;
}

function stopCameraMode() {
    modeVersion++;

    stopDetectionLoop();
    stopCamera();

    currentMode = "idle";

    UI.video.style.display = "none";

    if (UI.btnStart) UI.btnStart.disabled = false;
    if (UI.btnStop) UI.btnStop.disabled = true;

    resetUI();
    showPlaceholder();

    setStatus("Cámara detenida", "ready");
}

//#endregion

//#region Detección en cámara

async function detectOnceVideo() {
    const result = await faceapi
        .detectSingleFace(
            UI.video,
            tinyOptions({ size: 320, score: 0.5 })
        )
        .withFaceLandmarks()
        .withFaceExpressions()
        .withAgeAndGender();

    clearOverlay();

    if (!result) {
        setAnalysisEmpty("No se detectó ningún rostro");
        return;
    }

    const ageGender = formatAgeGenderES(
        result.age,
        result.gender,
        result.genderProbability
    );

    drawDetection(result, [ageGender]);
    updateSidebarSingle(result);
}

async function detectLoop(version) {
    if (currentMode !== "camera" || version !== modeVersion) return;

    if (detectionRunning) return;

    detectionRunning = true;

    try {
        await detectOnceVideo();
    } catch (error) {
        console.error("Error durante la detección facial:", error);
    } finally {
        detectionRunning = false;

        if (currentMode === "camera" && version === modeVersion) {
            detectLoopHandle = requestAnimationFrame(() => detectLoop(version));
        }
    }
}

//#endregion

//#region Modo imagen

async function startImageMode(file) {
    const version = ++modeVersion;

    try {
        stopDetectionLoop();
        stopCamera();

        currentMode = "image";

        showLoader();

        UI.btnStart.disabled = false;
        if (UI.btnStop) UI.btnStop.disabled = true;

        UI.video.style.display = "none";
        UI.image.style.display = "block";
        UI.image.style.objectFit = "contain";

        hidePlaceholder();
        resetUI();

        setStatus("Procesando imagen...", "loading");

        const url = URL.createObjectURL(file);

        try {
            await new Promise((resolve, reject) => {
                UI.image.onload = resolve;
                UI.image.onerror = () => reject(
                    new Error("No se pudo cargar la imagen seleccionada.")
                );

                UI.image.src = url;
            });

            if (version !== modeVersion) return;

            fitCanvasTo(UI.image);

            await detectAllInImage(version);

            if (version === modeVersion) {
                setStatus("Análisis de imagen completado", "ready");
            }

        } finally {
            URL.revokeObjectURL(url);
            UI.image.onload = null;
            UI.image.onerror = null;
        }

    } catch (error) {
        if (version !== modeVersion) return;

        resetUI();
        setStatus("No se pudo procesar la imagen", "error");

        console.error("Error al analizar la imagen:", error);

    } finally {
        hideLoader();
    }
}

//#endregion

//#region Detección múltiple en imagen

async function detectAllInImage(version) {
    clearOverlay();

    let results = await faceapi
        .detectAllFaces(
            UI.image,
            ssdOptions({ minConfidence: 0.18, maxResults: 100 })
        )
        .withFaceLandmarks()
        .withFaceExpressions()
        .withAgeAndGender();

    if (version !== modeVersion) return;

    if (!results?.length) {
        results = await faceapi
            .detectAllFaces(
                UI.image,
                tinyOptions({ size: 736, score: 0.3 })
            )
            .withFaceLandmarks()
            .withFaceExpressions()
            .withAgeAndGender();
    }

    if (version !== modeVersion) return;

    if (!results?.length) {
        setAnalysisEmpty("No se detectaron rostros en la imagen");
        return;
    }

    const ordered = sortDetectionsTopLeft(results);

    drawFaceCountBadge(ordered.length);

    ordered.forEach((result, index) => {
        const ageGender = formatAgeGenderES(
            result.age,
            result.gender,
            result.genderProbability
        );

        drawDetection(result, [ageGender], index + 1);
    });

    UI.gesture.textContent = `${ordered.length} rostro(s) detectado(s)`;
    UI.emotion.textContent = "Análisis múltiple";
    UI.ageGender.textContent = "Consulta los detalles técnicos";

    const summaries = ordered.map((result, index) => {
        const { x, y, width, height } = result.detection.box;

        return {
            id: index + 1,
            bbox: {
                x: Math.round(x),
                y: Math.round(y),
                w: Math.round(width),
                h: Math.round(height)
            },
            gesture: inferGesture(
                result.landmarks.positions,
                result.expressions
            ),
            emotion: dominantEmotionES(result.expressions),
            ageGender: formatAgeGenderES(
                result.age,
                result.gender,
                result.genderProbability
            )
        };
    });

    UI.bbox.textContent = JSON.stringify(summaries, null, 2);

    const landmarks = ordered.map(result =>
        result.landmarks.positions
            .slice(0, 10)
            .map(point => ({
                x: Math.round(point.x),
                y: Math.round(point.y)
            }))
    );

    UI.landmarks.textContent = JSON.stringify(landmarks, null, 2);
}

//#endregion

//#region Inicialización

async function init() {
    UI.video.style.display = "none";
    UI.image.style.display = "none";

    if (UI.btnStart) UI.btnStart.disabled = true;
    if (UI.btnStop) UI.btnStop.disabled = true;

    showPlaceholder();
    showEmptyResults();

    try {
        await loadModels();

        UI.btnStart.disabled = false;

        setStatus("Listo para analizar", "ready");

    } catch (error) {
        setStatus("Error al cargar los modelos", "error");

        console.error("Error al cargar los modelos:", error);
    }
}

//#endregion

init();

//#endregion
