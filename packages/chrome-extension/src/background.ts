import { sendToDocument, type SideClient } from './connection.js';
import { bridgeKey } from './protocol.js';

chrome.action.onClicked.addListener(({ windowId }) => {
  void chrome.sidePanel.open({ windowId });
});

// Chrome can tear down a side panel before its own final executeScript runs.
// The port belongs to one panel session, even across a rapid tab switch.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== bridgeKey || port.sender?.url !== chrome.runtime.getURL('panel.html'))
    return;
  port.onMessage.addListener(({ target, token }: SideClient) => {
    port.onDisconnect.addListener(() => {
      void sendToDocument(target, { token, task: { kind: 'close' } }).catch(() => {});
    });
  });
});
