(() => {
  const id = "G-R7YKR2G4CJ";
  const key = "analytics-consent";
  const disable = `ga-disable-${id}`;
  let choice;
  try { choice = localStorage.getItem(key); }
  catch (error) { console.warn("Analytics preference could not be read.", error); }

  const panel = document.createElement("section");
  panel.className = "analytics-choice";
  panel.setAttribute("aria-label", "Analytics preference");
  panel.hidden = true;
  panel.innerHTML = `<p>May I use Google Analytics to understand how this site is visited? If you agree, Google uses cookies and receives usage data, including your IP address.</p>
    <div class="analytics-choice__actions"><button type="button" data-choice="no">No thanks</button><button type="button" data-choice="yes">Allow analytics</button><a href="/methods/#privacy">More about privacy</a></div>
    <p class="analytics-choice__status" role="status"></p>`;
  document.body.append(panel);
  const status = panel.querySelector(".analytics-choice__status");
  const settings = document.querySelector("[data-analytics-settings]");
  if (settings) {
    settings.hidden = false;
    settings.addEventListener("click", () => {
      status.textContent = choice === "yes" ? "Analytics is currently allowed." : choice === "no" ? "Analytics is currently off." : "";
      panel.hidden = false;
      panel.querySelector("button").focus();
    });
  }

  function start() {
    if (document.getElementById("site-google-analytics")) return;
    window[disable] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("consent", "default", {
      analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied",
    });
    window.gtag("js", new Date());
    window.gtag("config", id, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: location.origin + location.pathname,
    });
    const script = document.createElement("script");
    script.id = "site-google-analytics";
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    script.onerror = () => console.warn("Google Analytics could not be loaded.");
    document.head.append(script);
  }

  function stop() {
    window[disable] = true;
    document.getElementById("site-google-analytics")?.remove();
    if (window.dataLayer) window.dataLayer.length = 0;
    for (const cookie of document.cookie.split(";")) {
      const name = cookie.trim().split("=")[0];
      if (name !== "_ga" && name !== `_ga_${id.slice(2)}`) continue;
      const parts = location.hostname.split(".");
      for (let i = 0; i < parts.length - 1; i++) {
        document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${parts.slice(i).join(".")}; SameSite=Lax`;
      }
      document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax`;
    }
  }

  panel.addEventListener("click", event => {
    const value = event.target.closest("button[data-choice]")?.dataset.choice;
    if (!value) return;
    if (value === "no") {
      choice = "no";
      stop();
    }
    try { localStorage.setItem(key, value); }
    catch (error) {
      console.warn("Analytics preference could not be saved.", error);
      status.textContent = value === "no"
        ? "Analytics is off in this tab, but your choice could not be saved. It may resume after a reload or in other tabs."
        : "Your choice could not be saved in this browser. Please allow site storage or clear site data.";
      return;
    }
    choice = value;
    panel.hidden = true;
    if (value === "yes") start();
    else if (window.gtag) location.reload();
  });
  window.addEventListener("storage", event => {
    if (event.storageArea !== localStorage || (event.key !== key && event.key !== null)) return;
    if (event.newValue !== "yes") {
      choice = event.newValue;
      stop();
      if (window.gtag) location.reload();
      else panel.hidden = event.newValue === "no";
    } else {
      choice = "yes";
      panel.hidden = true;
      start();
    }
  });
  if (choice === "yes") start();
  else if (choice !== "no") panel.hidden = false;
})();
