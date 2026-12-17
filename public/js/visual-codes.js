(function initVisualCodesModule() {
  if (typeof document === 'undefined' || !window.NiaevCiphers) return;

  const {
    cleanWithCaret,
    Y_CODE,
    T_CODE,
    renderVisualCode,
    cleanCry2,
    cry2Encrypt,
    cry2Decrypt
  } = window.NiaevCiphers;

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

    return function openDemo(code, secret = false) {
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
      if (secret) reveal.focus();
      else input.select();
    };
  }

  function setupCry2Dialog(dialog) {
    const title = dialog.querySelector('#cry2-title');
    const instructions = dialog.querySelector('#cry2-instructions');
    const modes = dialog.querySelector('#cry2-modes');
    const encBtn = dialog.querySelector('#cry2-enc');
    const decBtn = dialog.querySelector('#cry2-dec');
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

    function update() {
      const key = keyInput.value;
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

    return function openCry2() {
      title.textContent = 'cry2-web';
      instructions.textContent = 'Combines each character with a repeating key using XOR over a 110-character alphabet. Overflow codes appear as 3-digit numbers.';
      modes.hidden = false;
      textWrap.hidden = false;
      flip.hidden = false;
      keyInput.placeholder = 'Enter key...';
      keyHint.textContent = 'Up to 24 characters, no digits.';
      textInput.value = 'Olá, mundo';
      keyInput.value = 'chave';
      setMode('encrypt');
      dialog.showModal();
      textInput.select();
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

  tryY.hidden = tryT.hidden = tryCry2.hidden = beacon.hidden = moon.hidden = false;
  tryY.addEventListener('click', () => openDemo(Y_CODE));
  tryT.addEventListener('click', () => openDemo(T_CODE));
  tryCry2.addEventListener('click', () => openCry2());
  beacon.addEventListener('click', () => openDemo(Y_CODE, true));
  moon.addEventListener('click', () => openDemo(T_CODE, true));
}());
