import {
  app,
  BrowserWindow,
  dialog,
  protocol,
  session,
  systemPreferences,
} from 'electron';
import { isAbsolute, join } from 'node:path';
import {
  appId,
  appUrl,
  bundledResources,
  canNavigate,
  devUrl,
  isMicrophoneRequest,
  sameOrigin,
  schemePrivileges,
  webPreferences,
} from './security.mjs';

const development = !app.isPackaged && process.env.SINE_DESKTOP_DEV === '1';
const entry = development ? devUrl : appUrl;
app.setName('SINE');
app.setAppUserModelId(appId);
app.commandLine.appendSwitch('disable-background-networking');
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: schemePrivileges },
]);

// The standard Electron command-line override also lets smoke tests use a
// separate profile. Installed launches keep the stable SINE profile.
const profile = app.commandLine.getSwitchValue('user-data-dir');
if (isAbsolute(profile)) app.setPath('userData', profile);
else if (development)
  app.setPath('userData', join(app.getPath('appData'), 'SINE Development'));

async function allowMicrophone() {
  if (process.platform !== 'darwin') return true;
  return (
    systemPreferences.getMediaAccessStatus('microphone') === 'granted' ||
    systemPreferences.askForMediaAccess('microphone')
  );
}

function openWindow() {
  const window = new BrowserWindow({
    title: 'SINE',
    width: 1100,
    height: 850,
    minWidth: 360,
    minHeight: 480,
    backgroundColor: '#0c151c',
    webPreferences,
  });
  const contents = window.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-frame-navigate', (event) => {
    if (!event.isMainFrame || !canNavigate(event.url, entry))
      event.preventDefault();
  });
  contents.on('will-redirect', (event) => {
    if (!canNavigate(event.url, entry)) event.preventDefault();
  });
  contents.on('will-attach-webview', (event) => event.preventDefault());
  void window.loadURL(entry).catch(showStartupError);
}

function showStartupError(error) {
  dialog.showErrorBox('SINE se nepodařilo spustit', String(error));
  app.quit();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (window) {
      if (window.isMinimized()) window.restore();
      window.focus();
    } else if (app.isReady()) openWindow();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  void app
    .whenReady()
    .then(async () => {
      const browserSession = session.defaultSession;
      if (!development) {
        browserSession.protocol.handle(
          'app',
          await bundledResources(join(app.getAppPath(), 'dist')),
        );
        browserSession.webRequest.onBeforeRequest(
          {
            urls: [
              'http://*/*',
              'https://*/*',
              'ws://*/*',
              'wss://*/*',
              'file:///*',
            ],
          },
          (_, callback) => callback({ cancel: true }),
        );
      }
      browserSession.setPermissionCheckHandler(
        (contents, permission, origin, details) =>
          Boolean(
            contents &&
            canNavigate(contents.getURL(), entry) &&
            permission === 'media' &&
            details.isMainFrame &&
            details.mediaType === 'audio' &&
            sameOrigin(origin, entry),
          ),
      );
      browserSession.setPermissionRequestHandler(
        (contents, permission, callback, details) => {
          if (
            !contents ||
            !canNavigate(contents.getURL(), entry) ||
            !isMicrophoneRequest(permission, details, entry)
          ) {
            callback(false);
            return;
          }
          void allowMicrophone().then(
            (allowed) =>
              callback(
                allowed &&
                  !contents.isDestroyed() &&
                  canNavigate(contents.getURL(), entry),
              ),
            () => callback(false),
          );
        },
      );

      openWindow();
      app.on('activate', () => {
        if (!BrowserWindow.getAllWindows().length) openWindow();
      });
    })
    .catch(showStartupError);
}
