import { sendToDocument, type SideClient } from './connection.js';
import { bridgeKey } from './protocol.js';

chrome.action.onClicked.addListener(({ windowId }) => {
  void chrome.sidePanel.open({ windowId });
});

// Close the port's exact panel session even if the panel's final script never runs.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== bridgeKey || port.sender?.url !== chrome.runtime.getURL('panel.html'))
    return;
  port.onMessage.addListener(({ target, token }: SideClient) => {
    port.onDisconnect.addListener(() => {
      void sendToDocument(target, { token, task: { kind: 'close' } }).catch(() => {});
    });
  });
});
