(function initVisualCodesModule() {
  if (typeof document === 'undefined' || !window.NiaevCiphers) return;

  const {
    cleanWithCaret,
    Y_CODE,
    T_CODE,
    renderVisualCode,
    CRY2_SECRET_CIPHER,
    cleanCry2,
    cry2Encrypt,
    cry2Decrypt,
    verifyCry2Secret
  } = window.NiaevCiphers;

  const CRY2_HIGHLIGHT_SNIPPET = 'darkness never won';

  function emitSecretFound(id) {
    document.dispatchEvent(new CustomEvent('niaev:secret-found', {
      detail: { id }
    }));
  }

  function renderCry2Output(outputEl, text, highlightSnippet = false) {
    outputEl.textContent = '';
    if (!highlightSnippet) {
      outputEl.textContent = text;
      return;
    }
    const idx = text.toLowerCase().indexOf(CRY2_HIGHLIGHT_SNIPPET);
    if (idx === -1) {
      outputEl.textContent = text;
      return;
    }
    const end = idx + CRY2_HIGHLIGHT_SNIPPET.length;
    if (idx > 0) outputEl.appendChild(document.createTextNode(text.slice(0, idx)));
    const strong = document.createElement('strong');
    strong.textContent = text.slice(idx, end);
    outputEl.appendChild(strong);
    if (end < text.length) outputEl.appendChild(document.createTextNode(text.slice(end)));
  }

  function bindCleanedInput(field, getCleanFn, onChange) {
    field.addEventListener('input', () => {
      const { value, caret } = cleanWithCaret(field.value, field.selectionStart, getCleanFn());
      field.value = value;
      field.setSelectionRange(caret, caret);
      onChange();
    });
  }

  function setupVisualDialog(dialog) {
    const sheet = dialog.querySelector('svg');
    const input = dialog.querySelector('input');
    const reveal = dialog.querySelector('#reveal');
    const title = dialog.querySelector('h2');
    const instructions = dialog.querySelector('#instructions');
    const hint = dialog.querySelector('#hint');
    const more = dialog.querySelector('a');
    let activeCode = Y_CODE;

    function draw(message) {
      const { viewBox, markup } = renderVisualCode(message, activeCode);
      sheet.setAttribute('viewBox', viewBox);
      // Only numeric coordinates and fixed SVG primitives reach the markup.
      sheet.innerHTML = markup;
    }

    bindCleanedInput(input, () => activeCode.clean, () => draw(input.value));
    reveal.addEventListener('click', () => {
      reveal.hidden = true;
      input.parentElement.hidden = false;
      input.select();
    });

    return function openDemo(code, secret = false, achievementId = '') {
      activeCode = code;
      title.textContent = code.title;
      instructions.textContent = code.instructions;
      hint.textContent = code.hint;
      more.href = code.alphabet;
      input.parentElement.hidden = secret;
      reveal.hidden = !secret;
      input.value = secret ? code.secret : code.example;
      draw(input.value);
      dialog.showModal();
      if (secret) {
        reveal.focus();
        if (achievementId) emitSecretFound(achievementId);
      } else {
        input.select();
      }
    };
  }

  function setupCry2Dialog(dialog) {
    const title = dialog.querySelector('#cry2-title');
    const instructions = dialog.querySelector('#cry2-instructions');
    const modes = dialog.querySelector('#cry2-modes');
    const encBtn = dialog.querySelector('#cry2-enc');
    const decBtn = dialog.querySelector('#cry2-dec');
    const outputWrap = dialog.querySelector('#cry2-output-wrap');
    const outputLabel = dialog.querySelector('#cry2-output-label');
    const output = dialog.querySelector('#cry2-output');
    const flip = dialog.querySelector('#cry2-flip');
    const textWrap = dialog.querySelector('#cry2-text-wrap');
    const textLabel = dialog.querySelector('#cry2-text-label');
    const textInput = dialog.querySelector('#cry2-text');
    const hint = dialog.querySelector('#cry2-hint');
    const keyInput = dialog.querySelector('#cry2-key');
    const keyHint = dialog.querySelector('#cry2-key-hint');
    let mode = 'encrypt';
    let secretMode = false;

    function update() {
      const key = keyInput.value;
      if (secretMode) {
        if (!key) {
          outputWrap.classList.remove('decoded');
          outputLabel.textContent = 'Intercepted ciphertext';
          output.textContent = CRY2_SECRET_CIPHER;
          return;
        }
        const { decoded, solved } = verifyCry2Secret(key);
        outputWrap.classList.toggle('decoded', solved);
        outputLabel.textContent = solved ? 'Signal decoded' : 'Decoded attempt';
        renderCry2Output(output, decoded, solved);
        if (solved) emitSecretFound('channel-00');
        return;
      }
      outputWrap.classList.remove('decoded');
      const isEncrypt = mode === 'encrypt';
      outputLabel.textContent = isEncrypt ? 'Encrypted output' : 'Decrypted output';
      flip.firstChild.textContent = isEncrypt ? 'Send to Decrypt ' : 'Send to Encrypt ';
      const result = isEncrypt
        ? cry2Encrypt(textInput.value, key)
        : cry2Decrypt(textInput.value, key);
      output.textContent = result || (key ? 'Type a message below...' : 'Enter a key below...');
      flip.hidden = !result;
    }

    function setMode(nextMode) {
      mode = nextMode;
      const isEncrypt = mode === 'encrypt';
      encBtn.setAttribute('aria-pressed', String(isEncrypt));
      decBtn.setAttribute('aria-pressed', String(!isEncrypt));
      textInput.maxLength = isEncrypt ? 64 : 192;
      textLabel.textContent = isEncrypt ? 'Message' : 'Ciphertext';
      hint.textContent = isEncrypt
        ? 'Up to 64 letters (incl. accents), spaces and punctuation. No digits.'
        : 'Paste cry2-web ciphertext (letters, punctuation and 3-digit overflow codes).';
      textInput.value = cleanCry2(textInput.value, !isEncrypt).slice(0, textInput.maxLength);
      update();
    }

    encBtn.addEventListener('click', () => setMode('encrypt'));
    decBtn.addEventListener('click', () => setMode('decrypt'));
    flip.addEventListener('click', () => {
      const nextMode = mode === 'encrypt' ? 'decrypt' : 'encrypt';
      const current = output.textContent;
      if (!current) return;
      textInput.maxLength = nextMode === 'encrypt' ? 64 : 192;
      textInput.value = current.slice(0, textInput.maxLength);
      setMode(nextMode);
    });
    bindCleanedInput(textInput, () => value => cleanCry2(value, mode === 'decrypt'), update);
    bindCleanedInput(keyInput, () => value => cleanCry2(value, false), update);

    return function openCry2(secret = false) {
      secretMode = secret;
      title.textContent = secret ? 'CH 00 · cry2-web' : 'cry2-web';
      instructions.textContent = secret
        ? 'An intercepted CH 00 transmission. Find the CH 00 key hidden elsewhere on this page and enter it below to decode.'
        : 'Combines each character with a repeating key using XOR over a 110-character alphabet. Overflow codes appear as 3-digit numbers.';
      modes.hidden = secret;
      textWrap.hidden = secret;
      flip.hidden = secret;
      keyInput.placeholder = secret ? 'Enter CH 00 key...' : 'Enter key...';
      keyHint.textContent = secret
        ? 'Hint: look for CH 00 somewhere else on this page.'
        : 'Up to 24 characters, no digits.';
      if (secret) {
        keyInput.value = '';
        update();
      } else {
        textInput.value = 'Olá, mundo';
        keyInput.value = 'chave';
        setMode('encrypt');
      }
      dialog.showModal();
      if (secret) keyInput.focus();
      else textInput.select();
    };
  }

  const dialog = document.querySelector('#code-dialog');
  const cry2Dialog = document.querySelector('#cry2-dialog');
  if (!dialog?.showModal || !cry2Dialog?.showModal) return;

  const openDemo = setupVisualDialog(dialog);
  const openCry2 = setupCry2Dialog(cry2Dialog);
  const tryY = document.querySelector('#try-y');
  const tryT = document.querySelector('#try-t');
  const tryCry2 = document.querySelector('#try-cry2');
  const beacon = document.querySelector('#beacon');
  const moon = document.querySelector('#moon');
  const deadDrop = document.querySelector('#dead-drop');

  tryY.hidden = tryT.hidden = tryCry2.hidden = beacon.hidden = moon.hidden = deadDrop.hidden = false;
  tryY.addEventListener('click', () => openDemo(Y_CODE));
  tryT.addEventListener('click', () => openDemo(T_CODE));
  tryCry2.addEventListener('click', () => openCry2(false));
  beacon.addEventListener('click', () => openDemo(Y_CODE, true, 'antenna-signal'));
  moon.addEventListener('click', () => openDemo(T_CODE, true, 'moon-signal'));
  deadDrop.addEventListener('click', () => openCry2(true));
}());
