// Спільні правила для браузера (index.html) і сервера (api/order.js).
export function validate(data) {
  const { name, phone, email, details } = clean(data);
  const errors = {};

  if (!name) errors.name = "Вкажіть ім'я";
  else if (name.length > 100) errors.name = "Ім'я задовге";

  if (!phone && !email) {
    errors.phone = 'Вкажіть телефон або пошту';
  } else {
    const digits = phone.replace(/\D/g, '').length;
    if (phone && (!/^\+?[\d\s().-]{1,30}$/.test(phone) || digits < 10 || digits > 15)) {
      errors.phone = 'Перевірте номер телефону';
    }
    if (email && (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      errors.email = 'Перевірте адресу пошти';
    }
  }

  if (!details) errors.details = 'Опишіть замовлення';
  else if (details.length > 2000) errors.details = 'Опис задовгий';

  return errors;
}

export function clean(data) {
  const text = (value) => (typeof value === 'string' ? value.trim() : '');
  return {
    name: text(data?.name),
    phone: text(data?.phone),
    email: text(data?.email),
    details: text(data?.details),
  };
}
