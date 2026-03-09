document.addEventListener('DOMContentLoaded', () => {
    const webcam = document.getElementById('webcam');
    const skeleton = document.getElementById('skeleton');
    const gestureLabel = document.getElementById('gestureLabel');
    const transcriptFeed = document.getElementById('transcriptFeed');
    const testVoiceBtn = document.getElementById('testVoiceBtn');
    const confidenceValue = document.getElementById('confidenceValue');

    // Elements
    const cpuMetric = document.getElementById('cpuMetric');
    const latencyMetric = document.getElementById('latencyMetric');
    const pauseFeedBtn = document.getElementById('pauseFeedBtn');
    const clearFeedBtn = document.getElementById('clearFeedBtn');
    let isPaused = false;

    // Gesture State Machine
    let gestureState = 0; // 0: None, 1: Thumb Tucked (Step 1), 2: Trap Thumb (Step 2)
    let stateTimestamp = 0;
    const STATE_TIMEOUT = 3000; // 3 seconds to complete the gesture

    // MediaPipe Hands Initialization
    const hands = new Hands({
        locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }
    });

    hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.7,
        minTrackingConfidence: 0.7
    });

    const canvasElement = document.createElement('canvas');
    canvasElement.classList.add('skeleton-canvas');
    skeleton.appendChild(canvasElement);
    const canvasCtx = canvasElement.getContext('2d');

    function onResults(results) {
        // Handle CPU/Latency metrics simulation
        updateMetrics();

        canvasCtx.save();
        canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

        if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            const landmarks = results.multiHandLandmarks[0];

            // Draw landmarks
            drawConnectors(canvasCtx, landmarks, HAND_CONNECTIONS, { color: '#6366f1', lineWidth: 3 });
            drawLandmarks(canvasCtx, landmarks, { color: '#ffffff', lineWidth: 1, radius: 2 });

            // Gesture Logic
            detectHelpSignal(landmarks);
        } else {
            gestureLabel.innerText = "No hand detected";
            gestureLabel.style.color = "var(--text-dim)";
        }
        canvasCtx.restore();
    }

    hands.onResults(onResults);

    const camera = new Camera(webcam, {
        onFrame: async () => {
            await hands.send({ image: webcam });
        },
        width: 640,
        height: 480
    });
    camera.start();

    // Resize canvas to match video
    function resizeCanvas() {
        canvasElement.width = skeleton.clientWidth;
        canvasElement.height = skeleton.clientHeight;
    }
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    function detectHelpSignal(landmarks) {
        if (isPaused) return;

        // Landmarks Mapping (simplified for readability)
        // 0: Wrist, 4: Thumb Tip, 8: Index Tip, 12: Middle Tip, 16: Ring Tip, 20: Pinky Tip
        // 5: Index MCP, 9: Middle MCP, 13: Ring MCP, 17: Pinky MCP

        const thumbTip = landmarks[4];
        const indexTip = landmarks[8];
        const middleTip = landmarks[12];
        const ringTip = landmarks[16];
        const pinkyTip = landmarks[20];

        const wrist = landmarks[0];
        const middleMCP = landmarks[9];

        // 1. Is Palm Open? (Fingers extended)
        const isIndexExtended = indexTip.y < landmarks[6].y;
        const isMiddleExtended = middleTip.y < landmarks[10].y;
        const isRingExtended = ringTip.y < landmarks[14].y;
        const isPinkyExtended = pinkyTip.y < landmarks[18].y;

        // 2. Is Thumb Tucked? (Step 1)
        // Thumb tip is horizontal position between Index MCP and Pinky MCP usually indicates tucked
        const isThumbTucked = thumbTip.x > landmarks[17].x && thumbTip.x < landmarks[5].x ||
            thumbTip.x < landmarks[17].x && thumbTip.x > landmarks[5].x;

        // 3. Is Fist? (Step 2 - Trap Thumb)
        const isFist = !isIndexExtended && !isMiddleExtended && !isRingExtended && !isPinkyExtended;

        const currentTime = Date.now();

        // State Transitions
        if (isIndexExtended && isMiddleExtended && isRingExtended && isPinkyExtended && isThumbTucked) {
            if (gestureState !== 1) {
                gestureState = 1;
                stateTimestamp = currentTime;
                gestureLabel.innerText = "Step 1: Thumb Tucked";
                gestureLabel.style.color = "#fbbf24"; // Warning color
                confidenceValue.innerText = "Stage 1/2";
            }
        } else if (gestureState === 1 && isFist) {
            gestureState = 2;
            gestureLabel.innerText = "HELP SIGNAL DETECTED!";
            gestureLabel.style.color = "#ef4444"; // Red alert
            confidenceValue.innerText = "EMERGENCY";
            addTranscript("EMERGENCY: Signal for Help detected!");
            triggerAlert();

            // Reset after alert
            setTimeout(() => {
                gestureState = 0;
            }, 5000);
        }

        // Timeout state 1
        if (gestureState === 1 && (currentTime - stateTimestamp > STATE_TIMEOUT)) {
            gestureState = 0;
            gestureLabel.innerText = "Detecting...";
            gestureLabel.style.color = "var(--accent-color)";
        }
    }

    function triggerAlert() {
        const audio = new Audio('https://assets.mixkit.co/sfx/preview/mixkit-emergency-alert-alarm-1007.mp3');
        audio.volume = 0.5;
        // audio.play(); // Usually blocked without user interaction first

        // Visual alert on page
        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100vw';
        overlay.style.height = '100vh';
        overlay.style.border = '20px solid #ef4444';
        overlay.style.pointerEvents = 'none';
        overlay.style.zIndex = '9999';
        overlay.style.animation = 'pulse-red 1s infinite';
        document.body.appendChild(overlay);

        setTimeout(() => overlay.remove(), 5000);
    }

    function updateMetrics() {
        cpuMetric.innerText = `${(Math.random() * 5 + 15).toFixed(0)}%`;
        latencyMetric.innerText = `${(Math.random() * 4 + 10).toFixed(0)}ms`;
    }

    function addTranscript(text) {
        if (isPaused) return;

        const item = document.createElement('div');
        item.classList.add('feed-item');
        if (text.includes("EMERGENCY")) item.classList.add('emergency');

        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        const placeholder = transcriptFeed.querySelector('.placeholder');
        if (placeholder) placeholder.remove();

        item.innerHTML = `<span>${time}</span> <strong>${text}</strong>`;
        transcriptFeed.prepend(item);

        if (transcriptFeed.children.length > 20) {
            transcriptFeed.removeChild(transcriptFeed.lastChild);
        }
    }

    // Interactive Controls
    pauseFeedBtn.addEventListener('click', () => {
        isPaused = !isPaused;
        pauseFeedBtn.innerText = isPaused ? "Resume" : "Pause";
        pauseFeedBtn.classList.toggle('active', isPaused);
    });

    clearFeedBtn.addEventListener('click', () => {
        transcriptFeed.innerHTML = '<div class="feed-item placeholder">Feed cleared. Waiting for gestures...</div>';
    });

    // Voice Test
    testVoiceBtn.addEventListener('click', () => {
        const text = "Voice output system test. Help signal detection active.";
        const msg = new SpeechSynthesisUtterance(text);
        window.speechSynthesis.speak(msg);
        testVoiceBtn.innerText = "🔊 Testing...";
        setTimeout(() => testVoiceBtn.innerText = "Test Voice Output", 2000);
    });
});
