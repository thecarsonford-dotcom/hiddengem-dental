/* Dev only: renders the link-preview image (assets/og/share.jpg) from the live scene.
   Open http://localhost:8741/?capture and run `await HG_CAPTURE()` in the console.
   It needs tools/serve.py, which accepts the upload from localhost only. */
export function install(stage, story) {
  window.HG_CAPTURE = async () => {
    const W = 1200, H = 630; const size = stage.size();
    stage.resize(W, H); stage.setQuality(1);
    story.state.introT = 1; story.state.yaw = 0.62;
    for (let i = 0; i < 3; i++) { story.update(0, 4, 0, { px: 0, py: 0 }); stage.render(); }
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    g.drawImage(stage.renderer.domElement, 0, 0, W, H);
    const shade = g.createLinearGradient(0, 0, W * 0.6, 0); shade.addColorStop(0, 'rgba(4,16,15,.55)'); shade.addColorStop(1, 'rgba(4,16,15,0)');
    g.fillStyle = shade; g.fillRect(0, 0, W, H);
    await document.fonts.load('700 64px "Plus Jakarta Sans"'); await document.fonts.load('500 26px Inter');
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#35c4d3'; g.font = '600 19px Inter'; g.fillText('HIDDEN GEM DENTAL  ·  COCONUT CREEK, FL', 66, 222);
    g.font = '700 64px "Plus Jakarta Sans"'; g.fillStyle = '#f2f9fa'; g.fillText('Every smile', 64, 304);
    g.fillText('has a ', 64, 378); const w = g.measureText('has a ').width; g.fillStyle = '#7fe3ee'; g.fillText('hidden gem.', 64 + w, 378);
    g.fillStyle = '#b3c8cb'; g.font = '500 22px Inter'; g.fillText('Same-day crowns · Implants · 24/7 emergency line', 66, 432);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    const res = await fetch('/__save/og/share.jpg', { method: 'PUT', body: blob });
    stage.resize(size.W, size.H);
    return res.ok ? await res.text() : 'save failed: ' + res.status;
  };
}
