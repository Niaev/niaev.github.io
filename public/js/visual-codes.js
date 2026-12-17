(function initVisualCodesModule() {
  if (typeof document === 'undefined' || !window.NiaevCiphers) return;

  const {
    cleanWithCaret,
    Y_CODE,
    T_CODE,
    renderVisualCode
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

  const dialog = document.querySelector('#code-dialog');
  if (!dialog?.showModal) return;

  const openDemo = setupVisualDialog(dialog);
  const tryY = document.querySelector('#try-y');
  const tryT = document.querySelector('#try-t');

  tryY.hidden = tryT.hidden = false;
  tryY.addEventListener('click', () => openDemo(Y_CODE));
  tryT.addEventListener('click', () => openDemo(T_CODE));
}());
