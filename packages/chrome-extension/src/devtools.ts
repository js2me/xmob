chrome.devtools.panels.create('xmob', 'icon.png', 'panel.html?devtools', (panel) => {
  let content: Window | undefined;
  // onShown can precede the panel's React effects. Keep its current state
  // on the extension document so initialisation never implies visibility.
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
