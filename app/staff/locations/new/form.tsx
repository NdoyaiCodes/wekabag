"use client";

import { useActionState } from "react";
import { addShop, type Added } from "../actions";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const sizes = [["Small", "Daypacks, laptop bags", 50, 25], ["Medium", "Backpacks, carry-ons", 80, 18], ["Large", "Suitcases, hiking packs", 120, 10]] as const;

export default function NewShop() {
  const [state, action, pending] = useActionState<Added, FormData>(addShop, {});
  return (
    <form action={action} className="newshop">
      <fieldset className="card">
        <legend><i>01</i>Where</legend>
        <div className="two">
          <label>Shop name<input name="name" required minLength={2} maxLength={60} placeholder="Westlands" /></label>
          <label>City<input name="city" required minLength={2} maxLength={40} placeholder="Nairobi" /></label>
        </div>
        <label>Street address<input name="address" required minLength={3} maxLength={120} placeholder="Woodvale Grove" /></label>
        <label>Nearest landmark<input name="landmark" maxLength={80} placeholder="Sarit Centre" /></label>
        <label>How to find it<textarea name="directions" maxLength={400} rows={3} placeholder="From Sarit Centre, cross Waiyaki Way and walk 2 minutes. Look for the blue sign." /></label>
        <div className="two">
          <label>Map pin, latitude<input name="lat" required inputMode="decimal" pattern="-?\d{1,2}(\.\d+)?" placeholder="-1.262" /></label>
          <label>Map pin, longitude<input name="lng" required inputMode="decimal" pattern="\d{2}(\.\d+)?" placeholder="36.803" /></label>
        </div>
      </fieldset>
      <fieldset className="card">
        <legend><i>02</i>When</legend>
        <div className="three">
          <label>Opens<input name="opens" type="time" required defaultValue="07:00" /></label>
          <label>Closes<input name="closes" type="time" required defaultValue="22:00" /></label>
          <label>Most hours charged a day<input name="day_hours" type="number" required min={1} max={24} defaultValue={8} /></label>
        </div>
        <div className="days" role="group" aria-label="Closed on">
          <span className="muted">Closed on</span>
          {days.map((d, i) => <label key={d}><input type="checkbox" name={`closed-${i + 1}`} />{d}</label>)}
        </div>
      </fieldset>
      <fieldset className="card">
        <legend><i>03</i>Shelves and prices<span className="r">Each size has its own shelves</span></legend>
        {sizes.map(([name, fits, price, shelves]) => (
          <div key={name} className="three sizerow">
            <p><b>{name}</b><span className="muted">{fits}</span></p>
            <label>Shelves<input name={`shelves-${name}`} type="number" required min={0} max={500} defaultValue={shelves} /></label>
            <label>KSh an hour<input name={`price-${name}`} type="number" required min={1} max={100000} defaultValue={price} /></label>
          </div>
        ))}
      </fieldset>
      <fieldset className="card">
        <legend><i>04</i>Check and save</legend>
        <p className="muted">The shop is saved as a draft. Customers can&apos;t see it until you press Open for bookings on the Shops page. Staff, the WhatsApp number and message wording are set after saving.</p>
        {state.error && <p className="error" role="alert">{state.error}</p>}
        <button className="btn main wide" disabled={pending}>{pending ? "Saving…" : "Save as draft"}</button>
      </fieldset>
    </form>
  );
}
