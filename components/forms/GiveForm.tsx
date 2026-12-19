"use client";

import { useState, type ReactNode } from "react";

import { Church, Check, Copy, HeartHandshake, MessageCircle } from "lucide-react";

import {
  GIVE_AMOUNTS,
  GIVE_RECIPIENTS,
  type GiveRecipientId,
} from "@/lib/constants/helper_data";
import {
  COMMON_TEXTS,
  focusRing,
  inputClass,
  labelClass,
} from "@/lib/constants/helper_data";

const ICONS = { church: Church, pastor: HeartHandshake };

const formatLKR = (value: number) => `LKR ${value.toLocaleString("en-LK")}`;

function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-5 flex items-center gap-3 text-xl font-bold text-[#1c1411]">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1c1411] text-sm text-white">
          {number}
        </span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

const chipClass = (active: boolean) =>
  `cursor-pointer rounded-full border px-5 py-3 text-[15px] font-semibold transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-red-300 ${
    active
      ? "border-red-600 bg-red-600 text-white"
      : "border-stone-300 bg-white text-[#1c1411] hover:border-[#1c1411]"
  }`;

export default function GiveForm() {
  const [recipientId, setRecipientId] = useState<GiveRecipientId>("church");
  const [purpose, setPurpose] = useState(GIVE_RECIPIENTS[0].purposes[0]);
  const [amount, setAmount] = useState("");
  const [copied, setCopied] = useState(false);

  const recipient =
    GIVE_RECIPIENTS.find((item) => item.id === recipientId) ??
    GIVE_RECIPIENTS[0];
  const { account, onlineUrl } = recipient;
  const value = Number(amount);

  const chooseRecipient = (id: GiveRecipientId) => {
    const next = GIVE_RECIPIENTS.find((item) => item.id === id);
    if (!next) return;

    setRecipientId(id);
    setPurpose(next.purposes[0]);
    setCopied(false);
  };

  const copyAccountNumber = async () => {
    if (!account) return;

    try {
      await navigator.clipboard.writeText(account.accountNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const message = [
    "Hello, I would like to give.",
    `To: ${recipient.name}`,
    `Purpose: ${purpose}`,
    value ? `Amount: ${formatLKR(value)}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const whatsAppHref = `https://wa.me/${COMMON_TEXTS.WhatsApp.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 lg:grid-cols-[1.35fr_1fr] lg:gap-14">
      <div className="flex min-w-0 flex-col gap-12">
        <Step number={1} title="Who are you giving to?">
          <div className="grid gap-4 sm:grid-cols-2">
            {GIVE_RECIPIENTS.map((item) => {
              const Icon = ICONS[item.id];
              const active = item.id === recipientId;

              return (
                <label
                  key={item.id}
                  className={`relative flex cursor-pointer flex-col gap-4 rounded-3xl border-2 p-6 transition-all has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-red-300 ${
                    active
                      ? "border-red-600 bg-red-50"
                      : "border-stone-200 bg-white hover:border-stone-400"
                  }`}
                >
                  <input
                    type="radio"
                    name="recipient"
                    className="sr-only"
                    checked={active}
                    onChange={() => chooseRecipient(item.id)}
                  />

                  <span
                    className={`flex h-14 w-14 items-center justify-center rounded-2xl ${
                      active
                        ? "bg-red-600 text-white"
                        : "bg-stone-100 text-[#1c1411]"
                    }`}
                  >
                    <Icon className="h-7 w-7" aria-hidden />
                  </span>

                  {active && (
                    <Check
                      className="absolute right-5 top-5 h-6 w-6 text-red-600"
                      aria-hidden
                    />
                  )}

                  <span>
                    <span className="block text-2xl font-bold text-[#1c1411]">
                      {item.title}
                    </span>
                    <span className="mt-2 block text-[15px] leading-relaxed text-stone-600">
                      {item.description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </Step>

        <Step number={2} title="What is it for?">
          <div className="flex flex-wrap gap-3">
            {recipient.purposes.map((item) => (
              <label key={item} className={chipClass(item === purpose)}>
                <input
                  type="radio"
                  name="purpose"
                  className="sr-only"
                  checked={item === purpose}
                  onChange={() => setPurpose(item)}
                />
                {item}
              </label>
            ))}
          </div>
        </Step>

        <Step number={3} title="How much?">
          <div className="flex flex-wrap gap-3">
            {GIVE_AMOUNTS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={value === preset}
                onClick={() => setAmount(String(preset))}
                className={`${chipClass(value === preset)} ${focusRing}`}
              >
                {formatLKR(preset)}
              </button>
            ))}
          </div>

          <label htmlFor="give-amount" className={`${labelClass} mt-6`}>
            Or enter an amount (LKR)
          </label>
          <input
            id="give-amount"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={value ? value.toLocaleString("en-LK") : ""}
            onChange={(event) =>
              setAmount(event.target.value.replace(/\D/g, "").slice(0, 9))
            }
            className={`${inputClass} !text-2xl font-bold`}
          />
        </Step>
      </div>

      {/* Summary */}
      <aside className="h-fit min-w-0 rounded-3xl bg-[#1c1411] p-7 text-white lg:sticky lg:top-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-stone-400">
          Your gift
        </p>

        <div aria-live="polite">
          <p className="mt-3 break-words text-4xl font-black">
            {value ? formatLKR(value) : "Any amount"}
          </p>
          <p className="mt-2 text-stone-300">
            {purpose} · {recipient.name}
          </p>
        </div>

        <div className="my-7 h-px bg-white/15" />

        <h2 className="text-lg font-bold">Bank transfer</h2>

        {account ? (
          <div className="mt-4 rounded-2xl bg-white/10 p-5">
            <dl className="grid gap-3 text-[15px]">
              {[
                ["Bank", account.bank],
                ["Branch", account.branch],
                ["Account name", account.accountName],
                ["Account number", account.accountNumber],
              ].map(([term, detail]) => (
                <div key={term} className="flex justify-between gap-4">
                  <dt className="text-stone-400">{term}</dt>
                  <dd className="break-all text-right font-semibold">
                    {detail}
                  </dd>
                </div>
              ))}
            </dl>

            <button
              type="button"
              onClick={copyAccountNumber}
              className={`mt-5 flex w-full items-center justify-center gap-2 rounded-full border border-white/30 py-3 text-sm font-semibold transition-colors hover:bg-white/10 ${focusRing}`}
            >
              {copied ? (
                <Check className="h-4 w-4" aria-hidden />
              ) : (
                <Copy className="h-4 w-4" aria-hidden />
              )}
              {copied ? "Copied" : "Copy account number"}
            </button>
          </div>
        ) : (
          <p className="mt-3 rounded-2xl bg-white/10 p-5 text-[15px] leading-relaxed text-stone-300">
            Account details are not published yet. Please call{" "}
            {COMMON_TEXTS.Phone} or message us on WhatsApp.
          </p>
        )}

        <div className="mt-6 flex flex-col gap-3">
          {onlineUrl && (
            <a
              href={onlineUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`rounded-full bg-red-600 py-4 text-center font-bold transition-colors hover:bg-red-700 ${focusRing}`}
            >
              Give online
            </a>
          )}

          <a
            href={whatsAppHref}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex items-center justify-center gap-2 rounded-full bg-white py-4 font-bold text-[#1c1411] transition-colors hover:bg-stone-200 ${focusRing}`}
          >
            <MessageCircle className="h-5 w-5" aria-hidden />
            Tell us on WhatsApp
          </a>
        </div>

        <p className="mt-5 text-center text-sm text-stone-400">
          Giving is always optional.
        </p>
      </aside>
    </div>
  );
}