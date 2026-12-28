chrome.devtools.panels.create('xmob', 'icon.png', 'panel.html?devtools', (panel) => {
  let content: Window | undefined;
  panel.onShown.addListener((win) => {
    content = win;
    content.dispatchEvent(new Event('xmob-shown'));
  });
  panel.onHidden.addListener(() => content?.dispatchEvent(new Event('xmob-hidden')));
});
