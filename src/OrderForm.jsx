import { useRef, useState } from 'react';
import { validate } from '../shared/validate.js';

const empty = { name: '', phone: '', email: '', details: '', website: '' };

const failures = {
  403: 'Захист сприйняв вас за бота. Вимкніть блокувальник реклами, оновіть сторінку й спробуйте ще раз.',
  429: 'Забагато замовлень поспіль. Зачекайте 10 хвилин і спробуйте ще раз.',
};
const defaultFailure = 'Не вдалося відправити замовлення. Спробуйте ще раз трохи пізніше.';
const networkFailure = "Немає зв'язку із сервером. Перевірте інтернет, вимкніть блокувальник реклами й оновіть сторінку.";

// BotID виконує перевірку перед самим запитом і без свого скрипта може чекати вічно.
// Повторна відправка після тайм-ауту безпечна: сервер відкидає однакові замовлення.
const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));

function Field({ as: Tag = 'input', name, label, error, ...props }) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <Tag id={name} name={name} aria-invalid={Boolean(error)} aria-describedby={`${name}-error`} {...props} />
      <p className="error" id={`${name}-error`}>{error}</p>
    </div>
  );
}

export default function OrderForm() {
  const form = useRef(null);
  const [values, setValues] = useState(empty);
  const [checked, setChecked] = useState(false);
  const [state, setState] = useState({ step: 'edit' });
  const errors = checked ? validate(values) : {};
  const sending = state.step === 'sending';

  const field = (name) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event) => setValues({ ...values, [name]: event.target.value }),
  });

  async function submit(event) {
    event.preventDefault();
    if (sending) return;
    setChecked(true);
    const firstError = Object.keys(validate(values))[0];
    if (firstError) {
      setState({ step: 'edit' });
      form.current.elements[firstError].focus();
      return;
    }

    setState({ step: 'sending' });
    try {
      const request = fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const response = await Promise.race([request, timeout(20000)]);
      if (!response.ok) {
        setState({ step: 'edit', failure: failures[response.status] ?? defaultFailure });
        return;
      }
      const { number } = await response.json();
      setValues(empty);
      setChecked(false);
      setState({ step: 'done', number });
    } catch {
      setState({ step: 'edit', failure: networkFailure });
    }
  }

  if (state.step === 'done') {
    return (
      <div className="receipt" role="status">
        <h3>Замовлення прийнято</h3>
        {state.number && <p className="number">№{state.number}</p>}
        <p>Дякуємо! Скоро зв'яжемося з вами й усе уточнимо.</p>
        <button type="button" className="button" onClick={() => setState({ step: 'edit' })}>Замовити ще</button>
      </div>
    );
  }

  return (
    <form className="receipt" ref={form} onSubmit={submit} noValidate>
      <Field label="Ім'я" autoComplete="name" maxLength={100} {...field('name')} />
      <Field label="Телефон" type="tel" autoComplete="tel" maxLength={30} placeholder="+380 XX XXX XX XX" {...field('phone')} />
      <Field label="Пошта" type="email" autoComplete="email" maxLength={200} {...field('email')} />
      <Field as="textarea" label="Що бажаєте замовити" rows={4} maxLength={2000} {...field('details')} />
      <div className="trap" aria-hidden="true">
        <label htmlFor="website">Не заповнюйте це поле</label>
        <input id="website" tabIndex={-1} autoComplete="off" name="website" value={values.website}
          onChange={(event) => setValues({ ...values, website: event.target.value })} />
      </div>
      <button className="button" disabled={sending}>{sending ? 'Відправляємо…' : 'Відправити замовлення'}</button>
      <p className="failure" role="alert">{state.failure}</p>
    </form>
  );
}
