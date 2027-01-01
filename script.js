
document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const $ = id => document.getElementById(id);
// OLUNGA BACKEND CONNECTION
const BACKEND_URL = "https://olunga-video-backend.onrender.com";
  const videoLink = $("videoLink");
  const checkBtn = $("checkBtn");
  const message = $("message");
  const downloadOptions = $("downloadOptions");
  const downloadDetails = $("downloadDetails");
  const downloadBtn = $("downloadBtn");
  const downloadMessage = $("downloadMessage");

  const videoFile = $("videoFile");
  const preview = $("preview");
  const editTools = $("editTools");
  const exportBtn = $("exportBtn");
  const editMessage = $("editMessage");

  const recordBtn = $("recordVoiceBtn");
  const stopBtn = $("stopVoiceBtn");
  const voicePreview = $("voicePreview");
  const voiceMessage = $("voiceMessage");

  const blurBtn = $("blurModeBtn");
  const clearBlurBtn = $("clearBlurBtn");
  const blurMessage = $("blurMessage");

  let videoURL = null;
  let voiceURL = null;
  let voiceBlob = null;
  let mediaRecorder = null;
  let microphoneStream = null;
  let audioChunks = [];

  let blurArea = null;
  let blurMode = false;
  let selectionStart = null;
  let overlay = null;
  let exporting = false;

  // =====================================
  // 1. SOCIAL MEDIA LINK DETECTION
  // =====================================

  checkBtn.addEventListener("click", async () => {
    const value = videoLink.value.trim();

    downloadOptions.hidden = true;
    message.textContent = "";

    let url;

    try {
      url = new URL(value);
    } catch {
      message.textContent = "Please enter a valid video link.";
      return;
    }

    if (!["https:", "http:"].includes(url.protocol)) {
      message.textContent = "Please use a valid web link.";
      return;
    }

    const host = url.hostname.toLowerCase().replace(/^www\./, "");

    const platforms = [
      { name: "Facebook", hosts: ["facebook.com", "fb.watch"] },
      { name: "TikTok", hosts: ["tiktok.com"] },
      { name: "Instagram", hosts: ["instagram.com"] },
      { name: "YouTube", hosts: ["youtube.com", "youtu.be"] }
    ];

    const platform = platforms.find(item =>
      item.hosts.some(domain =>
        host === domain || host.endsWith("." + domain)
      )
    );

    if (!platform) {
      message.textContent = "This platform is not supported yet.";
      return;
    }

    downloadOptions.hidden = false;

    downloadDetails.textContent =
      platform.name + " video link successfully identified.";

    message.textContent = "Video link recognised!";
// Check connection to OLUNGA backend
message.textContent = "Video recognised. Connecting to OLUNGA server...";

try {
  const response = await fetch(`${BACKEND_URL}/health`);

  if (!response.ok) {
    throw new Error("Backend unavailable");
  }

  const result = await response.json();

  message.textContent =
    result.status === "online"
      ? "Video recognised! OLUNGA server connected."
      : "Video recognised, but server status is unavailable.";

} catch (error) {
  message.textContent =
    "Video recognised, but the server is not responding. Please try again.";
  console.error("Backend connection:", error);
}
    downloadBtn.disabled = true;

    downloadMessage.textContent =
      "Direct downloading is not connected yet. We need to connect an authorized video retrieval backend. You can still open the original video.";

    downloadBtn.textContent = "Download service coming soon";

    let openLink = $("openOriginalVideo");

    if (!openLink) {
      openLink = document.createElement("a");
      openLink.id = "openOriginalVideo";
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      openLink.style.display = "inline-block";
      openLink.style.marginTop = "15px";
      openLink.style.color = "#38bdf8";
      downloadDetails.after(openLink);
    }

    openLink.href = url.href;
    openLink.textContent = "Open original " + platform.name + " video";
  });

  // =====================================
  // 2. LOAD LOCAL VIDEO
  // =====================================

  videoFile.addEventListener("change", () => {
    const file = videoFile.files[0];

    if (!file) return;

    if (!file.type.startsWith("video/")) {
      editMessage.textContent = "Please select a valid video.";
      return;
    }

    if (videoURL) URL.revokeObjectURL(videoURL);

    videoURL = URL.createObjectURL(file);

    preview.src = videoURL;
    preview.hidden = false;
    editTools.hidden = false;

    blurArea = null;

    blurMessage.textContent =
      "Video loaded. Pause it to select a face or object to blur.";

    editMessage.textContent = "Your video is ready for editing.";

    createOverlay();
  });

  // =====================================
  // 3. BLUR SELECTION CANVAS
  // =====================================

  function createOverlay() {
    const old = $("videoEditorWrapper");
    if (old) old.remove();

    const wrapper = document.createElement("div");
    wrapper.id = "videoEditorWrapper";

    wrapper.style.position = "relative";
    wrapper.style.width = "100%";
    wrapper.style.marginTop = "15px";

    preview.parentNode.insertBefore(wrapper, preview);
    wrapper.appendChild(preview);

    overlay = document.createElement("canvas");
    overlay.id = "blurSelectionCanvas";

    overlay.style.position = "absolute";
    overlay.style.top = "0";
    overlay.style.left = "0";
    overlay.style.width = "100%";
    overlay.style.height = "100%";
    overlay.style.zIndex = "2";
    overlay.style.pointerEvents = "none";
    overlay.style.touchAction = "none";

    wrapper.appendChild(overlay);

    const ctx = overlay.getContext("2d");

    function resize() {
      if (!preview.videoWidth || !preview.videoHeight) return;

      overlay.width = preview.videoWidth;
      overlay.height = preview.videoHeight;

      wrapper.style.aspectRatio =
        preview.videoWidth + "/" + preview.videoHeight;

      draw();
    }

    preview.addEventListener("loadedmetadata", resize);
    window.addEventListener("resize", resize);

    if (preview.readyState >= 1) resize();

    function position(event) {
      const rect = overlay.getBoundingClientRect();

      return {
        x: Math.max(0, Math.min(
          overlay.width,
          (event.clientX - rect.left) * overlay.width / rect.width
        )),
        y: Math.max(0, Math.min(
          overlay.height,
          (event.clientY - rect.top) * overlay.height / rect.height
        ))
      };
    }

    overlay.addEventListener("pointerdown", event => {
      if (!blurMode) return;

      if (!preview.paused) {
        blurMessage.textContent = "Pause the video before selecting an area.";
        return;
      }

      selectionStart = position(event);
      blurArea = null;

      overlay.setPointerCapture(event.pointerId);
    });

    overlay.addEventListener("pointermove", event => {
      if (!selectionStart) return;

      const current = position(event);

      blurArea = {
        x: Math.min(selectionStart.x, current.x),
        y: Math.min(selectionStart.y, current.y),
        width: Math.abs(current.x - selectionStart.x),
        height: Math.abs(current.y - selectionStart.y)
      };

      draw();
    });

    overlay.addEventListener("pointerup", () => {
      if (!selectionStart) return;

      selectionStart = null;

      if (!blurArea || blurArea.width < 8 || blurArea.height < 8) {
        blurArea = null;
        draw();
        blurMessage.textContent = "Please select a larger area.";
        return;
      }

      blurMode = false;
      overlay.style.pointerEvents = "none";
      blurBtn.textContent = "Select Blur Area";

      draw();

      blurMessage.textContent =
        "Blur area selected! It will remain blurred throughout export.";
    });

    function draw() {
      ctx.clearRect(0, 0, overlay.width, overlay.height);

      if (!blurArea) return;

      ctx.fillStyle = "rgba(0,150,255,0.3)";
      ctx.fillRect(
        blurArea.x,
        blurArea.y,
        blurArea.width,
        blurArea.height
      );

      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 4;

      ctx.strokeRect(
        blurArea.x,
        blurArea.y,
        blurArea.width,
        blurArea.height
      );
    }

    overlay.drawSelection = draw;
  }

  blurBtn.addEventListener("click", () => {
    if (!preview.src) {
      blurMessage.textContent = "Upload a video first.";
      return;
    }

    if (!preview.paused) {
      blurMessage.textContent = "Pause the video first.";
      return;
    }

    blurMode = !blurMode;

    overlay.style.pointerEvents = blurMode ? "auto" : "none";

    blurBtn.textContent = blurMode
      ? "Cancel Selection"
      : "Select Blur Area";

    blurMessage.textContent = blurMode
      ? "Drag your mouse or finger over the face or object."
      : "Selection mode closed.";
  });

  clearBlurBtn.addEventListener("click", () => {
    blurArea = null;
    blurMode = false;

    if (overlay) {
      overlay.style.pointerEvents = "none";
      overlay.drawSelection();
    }

    blurBtn.textContent = "Select Blur Area";
    blurMessage.textContent = "Blur selection cleared.";
  });

  // =====================================
  // 4. RECORD VOICE
  // =====================================

  recordBtn.addEventListener("click", async () => {
    if (!navigator.mediaDevices?.getUserMedia ||
        !window.MediaRecorder) {
      voiceMessage.textContent =
        "Microphone recording is not supported by this browser.";
      return;
    }

    try {
      microphoneStream = await navigator.mediaDevices.getUserMedia({
        audio: true
      });

      audioChunks = [];

      const types = [
        "audio/webm;codecs=opus",
        "audio/webm"
      ];

      const mimeType = types.find(type =>
        MediaRecorder.isTypeSupported(type)
      );

      mediaRecorder = new MediaRecorder(
        microphoneStream,
        mimeType ? { mimeType } : {}
      );

      mediaRecorder.ondataavailable = event => {
        if (event.data.size > 0) audioChunks.push(event.data);
      };

      mediaRecorder.onstop = () => {
        voiceBlob = new Blob(audioChunks, {
          type: mediaRecorder.mimeType || "audio/webm"
        });

        if (voiceURL) URL.revokeObjectURL(voiceURL);

        voiceURL = URL.createObjectURL(voiceBlob);

        voicePreview.src = voiceURL;
        voicePreview.hidden = false;

        voiceMessage.textContent =
          "Voice recording ready! Listen before exporting.";

        microphoneStream.getTracks().forEach(track => track.stop());
        microphoneStream = null;
      };

      mediaRecorder.start();

      recordBtn.disabled = true;
      stopBtn.disabled = false;

      voiceMessage.textContent = "Recording your voice...";

    } catch (error) {
      voiceMessage.textContent =
        "Microphone permission denied or unavailable.";

      console.error(error);
    }
  });

  stopBtn.addEventListener("click", () => {
    if (mediaRecorder && mediaRecorder.state === "recording") {
      mediaRecorder.stop();

      recordBtn.disabled = false;
      stopBtn.disabled = true;
    }
  });

  // =====================================
  // 5. EXPORT VIDEO WITH BLUR AND VOICE
  // =====================================

  exportBtn.addEventListener("click", async () => {
    if (exporting) return;

    if (!preview.src || !preview.videoWidth) {
      editMessage.textContent = "Upload a video first.";
      return;
    }

    if (!window.MediaRecorder ||
        !HTMLCanvasElement.prototype.captureStream) {
      editMessage.textContent =
        "Your browser does not support video exporting.";
      return;
    }

    exporting = true;
    exportBtn.disabled = true;

    const canvas = document.createElement("canvas");
    canvas.width = preview.videoWidth;
    canvas.height = preview.videoHeight;

    const ctx = canvas.getContext("2d");

    const canvasStream = canvas.captureStream(30);

    let audioContext;
    let audioDestination;
    let videoCapture;
    let voiceElementSource;

    try {
      audioContext = new AudioContext();
      audioDestination = audioContext.createMediaStreamDestination();

      videoCapture = preview.captureStream
        ? preview.captureStream()
        : null;

      if (videoCapture) {
        const audioTracks = videoCapture.getAudioTracks();

        if (audioTracks.length) {
          const videoAudio = audioContext.createMediaStreamSource(
            new MediaStream(audioTracks)
          );

          videoAudio.connect(audioDestination);
        }
      }

      if (voiceBlob) {
        voiceElementSource = audioContext.createMediaElementSource(
          voicePreview
        );

        voiceElementSource.connect(audioDestination);
        voiceElementSource.connect(audioContext.destination);
      }

      const finalStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...audioDestination.stream.getAudioTracks()
      ]);

      const mimeTypes = [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm"
      ];

      const mimeType = mimeTypes.find(type =>
        MediaRecorder.isTypeSupported(type)
      );

      if (!mimeType) throw new Error("No supported export format.");

      const recorder = new MediaRecorder(finalStream, {
        mimeType
      });

      const chunks = [];

      recorder.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = url;
        link.download = "olunga-edited-video.webm";
        link.click();

        setTimeout(() => URL.revokeObjectURL(url), 60000);

        finalStream.getTracks().forEach(track => track.stop());
        canvasStream.getTracks().forEach(track => track.stop());

        if (videoCapture) {
          videoCapture.getTracks().forEach(track => track.stop());
        }

        if (audioContext && audioContext.state !== "closed") {
          await audioContext.close();
        }

        exporting = false;
        exportBtn.disabled = false;

        editMessage.textContent =
          "Your edited video has been exported successfully!";
      };

      recorder.onerror = () => {
        exporting = false;
        exportBtn.disabled = false;
        editMessage.textContent = "Video export failed.";
      };

      preview.pause();
      voicePreview.pause();

      preview.currentTime = 0;

      await new Promise(resolve => {
        preview.addEventListener("seeked", resolve, { once: true });
      });

      await audioContext.resume();

      recorder.start();

      let animationFrame;

      function render() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        ctx.filter = "none";
        ctx.drawImage(preview, 0, 0, canvas.width, canvas.height);

        if (blurArea) {
          const { x, y, width, height } = blurArea;

          ctx.save();
          ctx.beginPath();
          ctx.rect(x, y, width, height);
          ctx.clip();

          ctx.filter = "blur(18px)";

          ctx.drawImage(
            preview,
            0, 0, canvas.width, canvas.height
          );

          ctx.restore();
          ctx.filter = "none";
        }

        if (!preview.ended && !preview.paused) {
          animationFrame = requestAnimationFrame(render);
        } else if (recorder.state === "recording") {
          recorder.stop();
        }
      }

      preview.addEventListener("ended", () => {
        cancelAnimationFrame(animationFrame);

        if (recorder.state === "recording") {
          recorder.stop();
        }
      }, { once: true });

      preview.play();

      if (voiceBlob) {
        voicePreview.currentTime = 0;
        voicePreview.play();
      }

      render();

      editMessage.textContent =
        "Exporting video. Please wait until it finishes.";

    } catch (error) {
      console.error(error);

      exporting = false;
      exportBtn.disabled = false;

      if (audioContext && audioContext.state !== "closed") {
        await audioContext.close();
      }

      editMessage.textContent =
        "Export could not start. Please try again.";
    }
  });

  // =====================================
  // 6. CLEAN UP
  // =====================================

  window.addEventListener("beforeunload", () => {
    if (videoURL) URL.revokeObjectURL(videoURL);
    if (voiceURL) URL.revokeObjectURL(voiceURL);

    if (microphoneStream) {
      microphoneStream.getTracks().forEach(track => track.stop());
    }
  });

});
document.addEventListener("DOMContentLoaded", () => {
  const myVideoFile = document.getElementById("myVideoFile");
  const myVideoPreview = document.getElementById("myVideoPreview");
  const myVideoDetails = document.getElementById("myVideoDetails");
  const myVideoMessage = document.getElementById("myVideoMessage");
  const downloadOriginalBtn = document.getElementById("downloadOriginalBtn");
  const editMyVideoBtn = document.getElementById("editMyVideoBtn");
  const editorInput = document.getElementById("videoFile");

  let selectedMyVideo = null;
  let myVideoURL = null;

  myVideoFile.addEventListener("change", () => {
    const file = myVideoFile.files[0];

    if (!file) return;

    if (!file.type.startsWith("video/")) {
      myVideoMessage.textContent = "Please select a valid video file.";
      return;
    }

    selectedMyVideo = file;

    if (myVideoURL) {
      URL.revokeObjectURL(myVideoURL);
    }

    myVideoURL = URL.createObjectURL(file);

    myVideoPreview.src = myVideoURL;
    myVideoPreview.hidden = false;

    myVideoDetails.textContent =
      "Selected: " + file.name +
      " | Size: " + (file.size / (1024 * 1024)).toFixed(2) + " MB";

    downloadOriginalBtn.disabled = false;
    editMyVideoBtn.disabled = false;

    myVideoMessage.textContent =
      "Your video is ready. You can preview, download or edit it.";
  });

  downloadOriginalBtn.addEventListener("click", () => {
    if (!selectedMyVideo) return;

    const downloadURL = URL.createObjectURL(selectedMyVideo);
    const link = document.createElement("a");

    link.href = downloadURL;
    link.download = selectedMyVideo.name;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(downloadURL), 1000);

    myVideoMessage.textContent = "Your original video download has started.";
  });

  editMyVideoBtn.addEventListener("click", () => {
    if (!selectedMyVideo) return;

    try {
      const transfer = new DataTransfer();
      transfer.items.add(selectedMyVideo);

      editorInput.files = transfer.files;
      editorInput.dispatchEvent(
        new Event("change", { bubbles: true })
      );

      document.getElementById("editingStudio").scrollIntoView({
        behavior: "smooth"
      });

      myVideoMessage.textContent =
        "Your video has been sent to the editing studio.";
    } catch (error) {
      myVideoMessage.textContent =
        "Please select the same video directly in the editing studio.";
    }
  });
});
document.addEventListener("DOMContentLoaded", () => {
  const movingName = document.getElementById("movingName");

  if (!movingName) return;

  const names = [
    "SHANEL",
    "NAOMI",
    "CARSTINE",
    "OLUNGA THE EDITOR"
  ];

  let currentName = 0;
  let direction = 1;
  let position = 0;
  let animationFrame;

  function moveName() {
    const header = movingName.parentElement;
    const maxDistance = Math.max(
      0,
      header.clientWidth - movingName.offsetWidth
    );

    position += direction * 2;

    if (position >= maxDistance) {
      position = maxDistance;
      direction = -1;
      currentName = (currentName + 1) % names.length;
      movingName.textContent = names[currentName];
    } else if (position <= 0) {
      position = 0;
      direction = 1;
      currentName = (currentName + 1) % names.length;
      movingName.textContent = names[currentName];
    }

    movingName.style.transform = `translateX(${position}px)`;
    animationFrame = requestAnimationFrame(moveName);
  }

  moveName();
});
// OLUNGA THE EDITOR APP INSTALLATION SUPPORT
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .then(() => {
        console.log("OLUNGA app is ready.");
      })
      .catch(error => {
        console.error("App setup error:", error);
      });
  });
}



