const TOOLS = {
  ARROW: 'arrow',
  RECT: 'rect',
  CIRCLE: 'circle',
  TEXT: 'text',
  FREEHAND: 'freehand',
};

const COLORS = [
  { name: 'Red', value: '#ef4444' },
  { name: 'Blue', value: '#3b82f6' },
  { name: 'Green', value: '#22c55e' },
  { name: 'Yellow', value: '#eab308' },
  { name: 'White', value: '#ffffff' },
  { name: 'Black', value: '#000000' },
];

const MAX_HISTORY = 50;

export class AnnotationEditor {
  constructor() {
    this.overlay = null;
    this.bgCanvas = null;
    this.bgCtx = null;
    this.drawCanvas = null;
    this.drawCtx = null;
    this.currentTool = TOOLS.ARROW;
    this.currentColor = COLORS[0].value;
    this.history = [];
    this.isDrawing = false;
    this.startX = 0;
    this.startY = 0;
    this.freehandPoints = [];
    this.onSaveCallback = null;
    this.onCancelCallback = null;
    this.textInput = null;

    this._buildUI();
  }

  _buildUI() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'annotation-overlay';

    // Toolbar
    const toolbar = document.createElement('div');
    toolbar.className = 'annotation-toolbar';

    // Tool buttons
    const toolGroup = document.createElement('div');
    toolGroup.className = 'tool-group';
    const toolButtons = [
      { tool: TOOLS.ARROW, label: 'Arrow' },
      { tool: TOOLS.RECT, label: 'Rect' },
      { tool: TOOLS.CIRCLE, label: 'Circle' },
      { tool: TOOLS.TEXT, label: 'Text' },
      { tool: TOOLS.FREEHAND, label: 'Draw' },
    ];
    toolButtons.forEach(({ tool, label }) => {
      const btn = document.createElement('button');
      btn.textContent = label;
      btn.dataset.tool = tool;
      if (tool === this.currentTool) btn.classList.add('active');
      btn.addEventListener('click', () => this._setTool(tool));
      toolGroup.appendChild(btn);
    });
    toolbar.appendChild(toolGroup);

    // Color buttons
    const colorGroup = document.createElement('div');
    colorGroup.className = 'tool-group';
    COLORS.forEach(({ name, value }) => {
      const btn = document.createElement('button');
      btn.className = 'color-btn';
      btn.style.setProperty('--color', value);
      btn.style.background = value;
      btn.title = name;
      btn.dataset.color = value;
      if (value === this.currentColor) btn.classList.add('active');
      btn.addEventListener('click', () => this._setColor(value));
      colorGroup.appendChild(btn);
    });
    toolbar.appendChild(colorGroup);

    // Action buttons
    const actionGroup = document.createElement('div');
    actionGroup.className = 'tool-group';

    const btnUndo = document.createElement('button');
    btnUndo.textContent = 'Undo';
    btnUndo.addEventListener('click', () => this._undo());
    actionGroup.appendChild(btnUndo);

    const btnClear = document.createElement('button');
    btnClear.textContent = 'Clear';
    btnClear.addEventListener('click', () => this._clearAll());
    actionGroup.appendChild(btnClear);

    const btnCancel = document.createElement('button');
    btnCancel.textContent = 'Cancel';
    btnCancel.className = 'action-btn-cancel';
    btnCancel.addEventListener('click', () => this._cancel());
    actionGroup.appendChild(btnCancel);

    const btnSave = document.createElement('button');
    btnSave.textContent = 'Save';
    btnSave.className = 'action-btn-save';
    btnSave.addEventListener('click', () => this._save());
    actionGroup.appendChild(btnSave);

    toolbar.appendChild(actionGroup);
    this.overlay.appendChild(toolbar);

    // Canvas container
    const container = document.createElement('div');
    container.className = 'annotation-canvas-container';

    const wrapper = document.createElement('div');
    wrapper.className = 'annotation-canvas-wrapper';

    this.bgCanvas = document.createElement('canvas');
    this.bgCtx = this.bgCanvas.getContext('2d');

    this.drawCanvas = document.createElement('canvas');
    this.drawCanvas.className = 'overlay-canvas';
    this.drawCtx = this.drawCanvas.getContext('2d', { willReadFrequently: true });

    wrapper.appendChild(this.bgCanvas);
    wrapper.appendChild(this.drawCanvas);
    container.appendChild(wrapper);
    this.overlay.appendChild(container);

    // Mouse events on draw canvas
    this.drawCanvas.addEventListener('mousedown', (e) => this._onMouseDown(e));
    this.drawCanvas.addEventListener('mousemove', (e) => this._onMouseMove(e));
    this.drawCanvas.addEventListener('mouseup', (e) => this._onMouseUp(e));

    // Keyboard shortcut
    this._keyHandler = (e) => {
      if (e.key === 'Escape') this._cancel();
      if (e.key === 'z' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); this._undo(); }
    };

    document.body.appendChild(this.overlay);
  }

  open(dataUrl, onSave, onCancel) {
    this.onSaveCallback = onSave;
    this.onCancelCallback = onCancel;
    this.history = [];

    const img = new Image();
    img.onload = () => {
      this.bgCanvas.width = img.width;
      this.bgCanvas.height = img.height;
      this.drawCanvas.width = img.width;
      this.drawCanvas.height = img.height;
      this.bgCtx.drawImage(img, 0, 0);
      this.drawCtx.clearRect(0, 0, img.width, img.height);

      this._pushHistory();

      this.overlay.classList.add('visible');
      document.addEventListener('keydown', this._keyHandler);
    };
    img.src = dataUrl;
  }

  _close() {
    this.overlay.classList.remove('visible');
    document.removeEventListener('keydown', this._keyHandler);
    if (this.textInput) {
      this.textInput.remove();
      this.textInput = null;
    }
  }

  _setTool(tool) {
    this.currentTool = tool;
    this.overlay.querySelectorAll('[data-tool]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tool === tool);
    });
  }

  _setColor(color) {
    this.currentColor = color;
    this.overlay.querySelectorAll('.color-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.color === color);
    });
  }

  _pushHistory() {
    if (!this.drawCanvas.width || !this.drawCanvas.height) return;
    const data = this.drawCtx.getImageData(0, 0, this.drawCanvas.width, this.drawCanvas.height);
    this.history.push(data);
    if (this.history.length > MAX_HISTORY) {
      this.history.shift();
    }
  }

  _undo() {
    if (this.history.length <= 1) return;
    this.history.pop();
    const prev = this.history[this.history.length - 1];
    this.drawCtx.putImageData(prev, 0, 0);
  }

  _clearAll() {
    this.drawCtx.clearRect(0, 0, this.drawCanvas.width, this.drawCanvas.height);
    this.history = [];
    this._pushHistory();
  }

  _save() {
    const resultCanvas = document.createElement('canvas');
    resultCanvas.width = this.bgCanvas.width;
    resultCanvas.height = this.bgCanvas.height;
    const ctx = resultCanvas.getContext('2d');
    ctx.drawImage(this.bgCanvas, 0, 0);
    ctx.drawImage(this.drawCanvas, 0, 0);
    const dataUrl = resultCanvas.toDataURL('image/png');
    this._close();
    if (this.onSaveCallback) this.onSaveCallback(dataUrl);
  }

  _cancel() {
    this._close();
    if (this.onCancelCallback) this.onCancelCallback();
  }

  _getCanvasPos(e) {
    const rect = this.drawCanvas.getBoundingClientRect();
    const scaleX = this.drawCanvas.width / rect.width;
    const scaleY = this.drawCanvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  _onMouseDown(e) {
    // Don't start drawing if clicking on the text input
    if (this.textInput && this.textInput.contains(e.target)) return;

    if (this.currentTool === TOOLS.TEXT) {
      e.preventDefault();
      this._placeTextInput(e);
      return;
    }

    this.isDrawing = true;
    const pos = this._getCanvasPos(e);
    this.startX = pos.x;
    this.startY = pos.y;

    if (this.currentTool === TOOLS.FREEHAND) {
      this.freehandPoints = [pos];
    }
  }

  _onMouseMove(e) {
    if (!this.isDrawing) return;
    const pos = this._getCanvasPos(e);

    if (this.currentTool === TOOLS.FREEHAND) {
      this.drawCtx.strokeStyle = this.currentColor;
      this.drawCtx.lineWidth = 3;
      this.drawCtx.lineCap = 'round';
      this.drawCtx.lineJoin = 'round';
      const last = this.freehandPoints[this.freehandPoints.length - 1];
      this.drawCtx.beginPath();
      this.drawCtx.moveTo(last.x, last.y);
      this.drawCtx.lineTo(pos.x, pos.y);
      this.drawCtx.stroke();
      this.freehandPoints.push(pos);
      return;
    }

    if (this.history.length > 0) {
      const prev = this.history[this.history.length - 1];
      this.drawCtx.putImageData(prev, 0, 0);
    }
    this._drawShape(this.startX, this.startY, pos.x, pos.y, true);
  }

  _onMouseUp(e) {
    if (!this.isDrawing) return;
    this.isDrawing = false;
    const pos = this._getCanvasPos(e);

    if (this.currentTool === TOOLS.FREEHAND) {
      this._pushHistory();
      return;
    }

    if (this.history.length > 0) {
      const prev = this.history[this.history.length - 1];
      this.drawCtx.putImageData(prev, 0, 0);
    }
    this._drawShape(this.startX, this.startY, pos.x, pos.y, false);
    this._pushHistory();
  }

  _drawShape(x1, y1, x2, y2, isPreview) {
    const ctx = this.drawCtx;
    ctx.strokeStyle = this.currentColor;
    ctx.fillStyle = this.currentColor;
    ctx.lineWidth = this.currentTool === TOOLS.ARROW ? 3 : 2;
    ctx.lineCap = 'round';

    switch (this.currentTool) {
      case TOOLS.ARROW:
        this._drawArrow(ctx, x1, y1, x2, y2);
        break;
      case TOOLS.RECT:
        ctx.beginPath();
        ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
        break;
      case TOOLS.CIRCLE: {
        const rx = Math.abs(x2 - x1) / 2;
        const ry = Math.abs(y2 - y1) / 2;
        const cx = (x1 + x2) / 2;
        const cy = (y1 + y2) / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
    }
  }

  _drawArrow(ctx, x1, y1, x2, y2) {
    const headLen = 15;
    const angle = Math.atan2(y2 - y1, x2 - x1);

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(
      x2 - headLen * Math.cos(angle - Math.PI / 6),
      y2 - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      x2 - headLen * Math.cos(angle + Math.PI / 6),
      y2 - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();
  }

  _placeTextInput(e) {
    // Commit any existing text input first
    if (this.textInput) {
      this._commitTextInput();
    }

    const canvasPos = this._getCanvasPos(e);
    const rect = this.drawCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'annotation-text-input';
    input.style.left = `${x}px`;
    input.style.top = `${y}px`;
    input.style.position = 'absolute';
    input.style.zIndex = '10';
    input.placeholder = 'Type text...';
    // Stop mousedown from propagating so canvas doesn't steal focus
    input.addEventListener('mousedown', (ev) => ev.stopPropagation());

    const wrapper = this.drawCanvas.parentElement;
    wrapper.appendChild(input);
    this.textInput = input;
    this._textCanvasPos = canvasPos;

    // Delay focus so it happens after the current mousedown event completes
    setTimeout(() => input.focus(), 0);

    let committed = false;
    const commitText = () => {
      if (committed) return;
      committed = true;
      const text = input.value.trim();
      if (text) {
        const ctx = this.drawCtx;
        ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, sans-serif';
        const metrics = ctx.measureText(text);
        const padding = 4;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(
          canvasPos.x - padding,
          canvasPos.y - 16 - padding,
          metrics.width + padding * 2,
          20 + padding * 2
        );

        ctx.fillStyle = this.currentColor;
        ctx.fillText(text, canvasPos.x, canvasPos.y);

        this._pushHistory();
      }
      if (input.parentElement) input.remove();
      this.textInput = null;
    };

    input.addEventListener('keydown', (ev) => {
      ev.stopPropagation(); // Prevent Escape from closing the whole editor
      if (ev.key === 'Enter') {
        ev.preventDefault();
        commitText();
      } else if (ev.key === 'Escape') {
        committed = true;
        if (input.parentElement) input.remove();
        this.textInput = null;
      }
    });

    input.addEventListener('blur', () => {
      // Small delay to allow click-to-commit vs accidental blur
      setTimeout(() => commitText(), 100);
    });
  }

  _commitTextInput() {
    if (!this.textInput) return;
    // Trigger blur which will commit
    this.textInput.blur();
  }
}
