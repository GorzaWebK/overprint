// Overprint: boot the zine, or the level editor at ?editor.
import { App } from './ui/app.js';

const params = new URLSearchParams(location.search);
if (params.has('editor')) {
  import('./editor/editor.js').then((m) => m.startEditor());
} else {
  window.overprint = new App();
}
