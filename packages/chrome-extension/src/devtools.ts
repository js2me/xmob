chrome.devtools.panels.create('xmob', 'icon.png', 'panel.html?devtools', (panel) => {
  let content: Window | undefined;
  // Persist visibility before React effects run; initialization does not mean visible.
  function visible(shown: boolean) {
    if (!content) return;
    content.document.documentElement.toggleAttribute('data-xmob-visible', shown);
    content.dispatchEvent(new Event(shown ? 'xmob-shown' : 'xmob-hidden'));
  }
  panel.onShown.addListener((win) => {
    content = win;
    visible(true);
  });
  panel.onHidden.addListener(() => visible(false));
});
