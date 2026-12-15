import { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COOLDOWN = 30000;
const stored = (key, value) => { try { if (value === undefined) return Number(localStorage.getItem(key)) || 0; localStorage.setItem(key, value); } catch { return 0; } };

const APPS_SCRIPT_URL = import.meta.env.VITE_APPS_SCRIPT_URL || '';
const FORM_SECRET = import.meta.env.VITE_FORM_SECRET || 'reignfm-form-2026';

export default function Form({ collection, fields, button = 'Send', success }) {
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [state, setState] = useState('idle'); // idle | sending | sent | error
  const [notice, setNotice] = useState('');
  const opened = useRef(Date.now());
  const set = (name, value) => setValues((p) => ({ ...p, [name]: value }));

  async function onSubmit(e) {
    e.preventDefault();
    if (state === 'sending') return;
    const data = {};
    const errs = {};
    fields.forEach((f) => {
      const v = (values[f.name] || '').trim();
      const max = f.max || (f.type === 'textarea' ? 2000 : 200);
      if (f.required && !v) errs[f.name] = `${f.label} is required.`;
      else if (v.length > max) errs[f.name] = `${f.label} must be ${max} characters or fewer.`;
      else if (f.type === 'email' && v && !EMAIL.test(v)) errs[f.name] = 'Enter a valid email address.';
      if (v) data[f.name] = v;
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (values.website || Date.now() - opened.current < 2000) return setState('sent'); // honeypot filled or sent too fast: drop quietly
    const key = `rfm:sent:${collection}`;
    if (Date.now() - stored(key) < COOLDOWN) {
      setState('error');
      setNotice('You just sent something. Please wait a few seconds before sending again.');
      return;
    }
    setState('sending');
    setNotice('');
    try {
      await submitFormViaAppsScript(collection, data);
      stored(key, String(Date.now()));
      setValues({});
      setState('sent');
    } catch (err) {
      setState('error');
      setNotice(err.message === 'NOT_CONFIGURED'
        ? 'This form is not connected yet. Add VITE_APPS_SCRIPT_URL to your .env file and restart the app.'
        : 'Something went wrong and nothing was sent. Check your connection and try again.');
    }
  }

  async function submitFormViaAppsScript(collection, data) {
    if (!APPS_SCRIPT_URL) throw new Error('NOT_CONFIGURED');

    const payload = {
      _token: FORM_SECRET,
      formType: collection,
      ...data,
    };

    // no-cors matches the Apps Script webhook pattern (no response body readable)
    await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      mode: 'no-cors',
      body: JSON.stringify(payload),
    });

    return { ok: true };
  }

  if (state === 'sent') {
    return (
      <div className="notice notice--ok" role="status">
        <p>{success}</p>
        <button className="chip" onClick={() => { setState('idle'); opened.current = Date.now(); }}>Send another</button>
      </div>
    );
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate>
      {fields.map((f) => {
        const id = `${collection}-${f.name}`;
        const props = {
          id, name: f.name, value: values[f.name] || '', required: f.required,
          'aria-invalid': !!errors[f.name], 'aria-describedby': errors[f.name] ? `${id}-e` : undefined,
          onChange: (e) => set(f.name, e.target.value),
        };
        return (
          <div className="field" key={f.name}>
            <label htmlFor={id}>{f.label}{!f.required && ' (optional)'}</label>
            {f.options ? (
              <select {...props}><option value="">Choose one</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>
            ) : f.type === 'textarea' ? <textarea rows="5" {...props} /> : <input type={f.type || 'text'} {...props} />}
            {errors[f.name] && <span className="err" id={`${id}-e`} role="alert">{errors[f.name]}</span>}
          </div>
        );
      })}
      <input className="hp" name="website" tabIndex="-1" autoComplete="off" aria-hidden="true" value={values.website || ''} onChange={(e) => set('website', e.target.value)} />
      {state === 'error' && <p className="notice" role="alert">{notice}</p>}
      <button className="pill" disabled={state === 'sending'}>
        {state === 'sending' && <Loader2 className="spin" />}{state === 'sending' ? 'Sending…' : button}
      </button>
    </form>
  );
}
