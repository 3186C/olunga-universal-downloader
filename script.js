
document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const videoLink = document.getElementById("videoLink");
  const checkBtn = document.getElementById("checkBtn");
  const message = document.getElementById("message");

  const videoFile = document.getElementById("videoFile");
  const preview = document.getElementById("preview");
  const editTools = document.getElementById("editTools");
  const exportBtn = document.getElementById("exportBtn");
  const editMessage = document.getElementById("editMessage");

  let videoURL = null;
  let selection = null;
  let selectionCanvas = null;
  let selectionContext = null;
  let startPoint = null;
  let exporting = false;

  // ===================================
  // 1. DETECT VIDEO PLATFORMS
  // ===================================

  checkBtn.addEventListener("click", () => {
    const value = videoLink.value.trim();

    if (!value) {
      message.textContent = "Please paste a video link first.";
      return;
    }

    let url;

    try {
      url = new URL(value);
    } catch {
      message.textContent = "That is not a valid video link.";
      return;
    }

    if (!["https:", "http:"].includes(url.protocol)) {
      message.textContent = "Please enter a valid web link.";
      return;
    }

    const host = url.hostname.toLowerCase().replace(/^www\./, "");

    let platform = "";

    if (
      host === "facebook.com" ||
      host.endsWith(".facebook.com") ||
      host === "fb.watch"
    ) {
      platform = "Facebook";
    } else if (
      host === "tiktok.com" ||
      host.endsWith(".tiktok.com")
    ) {
      platform = "TikTok";
    } else if (
      host === "instagram.com" ||
      host.endsWith(".instagram.com")
    ) {
      platform = "Instagram";
    } else if (
      host === "youtube.com" ||
      host.endsWith(".youtube.com") ||
      host === "youtu.be"
    ) {
      platform = "YouTube";
    }

    if (!platform) {
      message.textContent = "Sorry, this platform is not supported.";
      return;
    }

    message.textContent =
      platform + " link detected! This is the link: " + url.href;

    // Open the original platform link.
    // Actual video retrieval requires an authorized backend.
    const openLink = document.createElement("a");
    openLink.href = url.href;
    openLink.target = "_blank";
    openLink.rel = "noopener noreferrer";
    openLink.textContent = " Open video on " + platform;
    openLink.style.display = "block";
    openLink.style.marginTop = "12px";
    openLink.style.color = "#38bdf8";

    const oldLink = document.getElementById("platformLink");
    if (oldLink) oldLink.remove();

    openLink.id = "platformLink";
    message.after(openLink);
  });

  // ===================================
  // 2. LOAD LOCAL VIDEO
  // ===================================

  videoFile.addEventListener("change", () => {
    const file = videoFile.files[0];

    if (!file) return;

    if (!file.type.startsWith("video/")) {
      editMessage.textContent = "Please select a video file.";
      return;
    }

    if (videoURL) {
      URL.revokeObjectURL(videoURL);
    }

    videoURL = URL.createObjectURL(file);

    preview.src = videoURL;
    preview.hidden = false;
    editTools.hidden = false;

    selection = null;
    editMessage.textContent =
      "Video loaded. Play or pause it, then select the watermark area.";

    createSelectionCanvas();
  });

  // ===================================
  // 3. WATERMARK SELECTION CANVAS
  // ===================================

  function createSelectionCanvas() {
    const oldCanvas = document.getElementById("selectionCanvas");

    if (oldCanvas) oldCanvas.remove();

    const wrapper = document.createElement("div");

    wrapper.style.position = "relative";
    wrapper.style.width = "100%";
    wrapper.style.marginTop = "10px";

    selectionCanvas = document.createElement("canvas");
    selectionCanvas.id = "selectionCanvas";

    selectionCanvas.style.position = "absolute";
    selectionCanvas.style.inset = "0";
    selectionCanvas.style.width = "100%";
    selectionCanvas.style.height = "100%";
    selectionCanvas.style.cursor = "crosshair";
    selectionCanvas.style.touchAction = "none";

    preview.after(wrapper);
    wrapper.appendChild(selectionCanvas);

    selectionContext = selectionCanvas.getContext("2d");

    const resizeCanvas = () => {
      if (!preview.videoWidth || !preview.videoHeight) return;

      selectionCanvas.width = preview.videoWidth;
      selectionCanvas.height = preview.videoHeight;

      wrapper.style.aspectRatio =
        preview.videoWidth + " / " + preview.videoHeight;

      drawSelection();
    };

    preview.addEventListener("loadedmetadata", resizeCanvas);
    preview.addEventListener("resize", resizeCanvas);

    if (preview.readyState >= 1) resizeCanvas();

    selectionCanvas.addEventListener("pointerdown", (event) => {
      const rect = selectionCanvas.getBoundingClientRect();

      startPoint = {
        x: (event.clientX - rect.left) *
          selectionCanvas.width / rect.width,
        y: (event.clientY - rect.top) *
          selectionCanvas.height / rect.height
      };

      selection = null;
      selectionCanvas.setPointerCapture(event.pointerId);
    });

    selectionCanvas.addEventListener("pointermove", (event) => {
      if (!startPoint) return;

      const rect = selectionCanvas.getBoundingClientRect();

      const x = (event.clientX - rect.left) *
        selectionCanvas.width / rect.width;

      const y = (event.clientY - rect.top) *
        selectionCanvas.height / rect.height;

      selection = {
        x: Math.min(startPoint.x, x),
        y: Math.min(startPoint.y, y),
        width: Math.abs(x - startPoint.x),
        height: Math.abs(y - startPoint.y)
      };

      drawSelection();
    });

    selectionCanvas.addEventListener("pointerup", () => {
      startPoint = null;

      if (selection && selection.width > 5 && selection.height > 5) {
        editMessage.textContent =
          "Area selected! Export will blur this area.";
      } else {
        selection = null;
        drawSelection();
        editMessage.textContent = "Select a larger area.";
      }
    });
  }

  function drawSelection() {
    if (!selectionCanvas || !selectionContext) return;

    selectionContext.clearRect(
      0, 0, selectionCanvas.width, selectionCanvas.height
    );

    if (!selection) return;

    selectionContext.fillStyle = "rgba(0, 150, 255, 0.25)";
    selectionContext.fillRect(
      selection.x,
      selection.y,
      selection.width,
      selection.height
    );

    selectionContext.strokeStyle = "#38bdf8";
    selectionContext.lineWidth = 4;

    selectionContext.strokeRect(
      selection.x,
      selection.y,
      selection.width,
      selection.height
    );
  }

  // ===================================
  // 4. EXPORT EDITED VIDEO
  // ===================================

  exportBtn.addEventListener("click", async () => {
    if (exporting) return;

    if (!preview.src || !preview.videoWidth) {
      editMessage.textContent = "Load a video first.";
      return;
    }

    if (!selection) {
      editMessage.textContent =
        "Select the watermark area before exporting.";
      return;
    }

    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      editMessage.textContent =
        "Your browser does not support video export.";
      return;
    }

    exporting = true;
    exportBtn.disabled = true;

    const canvas = document.createElement("canvas");
    canvas.width = preview.videoWidth;
    canvas.height = preview.videoHeight;

    const ctx = canvas.getContext("2d");

    const stream = canvas.captureStream(30);

    // Preserve audio when the browser permits video capture.
    let sourceStream = null;

    try {
      if (preview.captureStream) {
        sourceStream = preview.captureStream();

        sourceStream.getAudioTracks().forEach(track => {
          stream.addTrack(track);
        });
      }
    } catch (error) {
      console.warn("Audio capture unavailable:", error);
    }

    const mimeTypes = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm"
    ];

    const mimeType = mimeTypes.find(type =>
      MediaRecorder.isTypeSupported(type)
    );

    if (!mimeType) {
      editMessage.textContent = "Video export format unavailable.";
      exporting = false;
      exportBtn.disabled = false;
      return;
    }

    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks = [];

    recorder.ondataavailable = event => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      const downloadURL = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = downloadURL;
      link.download = "olunga-edited-video.webm";
      link.click();

      setTimeout(() => URL.revokeObjectURL(downloadURL), 60000);

      stream.getTracks().forEach(track => track.stop());

      if (sourceStream) {
        sourceStream.getTracks().forEach(track => track.stop());
      }

      exporting = false;
      exportBtn.disabled = false;

      editMessage.textContent =
        "Your edited video has been exported!";
    };

    recorder.onerror = () => {
      exporting = false;
      exportBtn.disabled = false;
      editMessage.textContent = "Export failed. Please try again.";
    };

    const wasPaused = preview.paused;
    const originalTime = preview.currentTime;

    try {
      preview.currentTime = 0;
      await new Promise(resolve => {
        preview.addEventListener("seeked", resolve, { once: true });
      });

      recorder.start();

      let animationFrame;

      function renderFrame() {
        ctx.filter = "none";
        ctx.drawImage(preview, 0, 0, canvas.width, canvas.height);

        // Blur only the selected area.
        ctx.save();
        ctx.filter = "blur(18px)";

        ctx.drawImage(
          canvas,
          selection.x,
          selection.y,
          selection.width,
          selection.height,
          selection.x - 20,
          selection.y - 20,
          selection.width + 40,
          selection.height + 40
        );

        ctx.restore();

        if (!preview.ended && !preview.paused) {
          animationFrame = requestAnimationFrame(renderFrame);
        } else if (recorder.state === "recording") {
          recorder.stop();
        }
      }

      preview.play();
      renderFrame();

      preview.addEventListener("ended", () => {
        cancelAnimationFrame(animationFrame);

        if (recorder.state === "recording") recorder.stop();

        if (wasPaused) {
          preview.pause();
        }

        preview.currentTime = originalTime;
      }, { once: true });

      editMessage.textContent = "Exporting your edited video...";

    } catch (error) {
      console.error(error);

      if (recorder.state === "recording") recorder.stop();

      exporting = false;
      exportBtn.disabled = false;
      editMessage.textContent = "Could not export this video.";
    }
  });

});

