// Screenshot for the report (needs npm start).
import { shoot } from './shot.js';
await shoot([{ file: 'report/figures/tool.png', url: 'http://127.0.0.1:4330/', width: 1300, height: 725, scale: 3, wait: "document.querySelectorAll('.prob').length===4&&!!document.querySelector('#plot path')", grey: true }]);
