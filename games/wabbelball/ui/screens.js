// All screens by name (see App.go).
import { mainScreen, helpScreen, pauseScreen } from './screens/menu.js';
import { singleScreen, localScreen, trainingScreen, trainingHud, resultsScreen } from './screens/play.js';
import { customizeScreen, progressScreen, statsScreen } from './screens/collection.js';
import { settingsScreen } from './screens/settings.js';
import { replaysScreen, replayView } from './screens/replays.js';
import { onlineScreen } from '../net/ui.js';

export const SCREENS = {
  main: mainScreen,
  help: helpScreen,
  pause: pauseScreen,
  single: singleScreen,
  local: localScreen,
  training: trainingScreen,
  trainingHud,
  results: resultsScreen,
  customize: customizeScreen,
  progress: progressScreen,
  stats: statsScreen,
  settings: settingsScreen,
  replays: replaysScreen,
  replayView,
  online: onlineScreen,
};
