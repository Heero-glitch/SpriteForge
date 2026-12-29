/** Confirmação dentro do app: funciona igual no navegador, na PWA e no APK. */
export function ask(message: string, action = 'Excluir'): Promise<boolean> {
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'backdrop';
    back.style.zIndex = '20';
    const box = document.createElement('div');
    box.className = 'modal';
    box.setAttribute('role', 'alertdialog');
    const text = document.createElement('p');
    text.textContent = message;
    const row = document.createElement('div');
    row.className = 'row wrap';
    const button = (label: string, value: boolean, cls = '') => {
      const b = document.createElement('button');
      b.textContent = label;
      b.className = cls;
      b.onclick = () => { back.remove(); resolve(value); };
      row.appendChild(b);
    };
    button('Cancelar', false);
    button(action, true, 'primary');
    box.append(text, row);
    back.appendChild(box);
    document.body.appendChild(back);
  });
}
