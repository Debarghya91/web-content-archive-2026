/* Verified brochure download: the PDF is returned only by /api/brochure
   after the server validates the Supabase session and verified email. */
(function () {
  "use strict";
  var TOKEN_KEY = "sb-eofsotgclhwsdwvbbtib-auth-token";

  function accessToken() {
    try {
      var session = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
      return session && session.access_token ? String(session.access_token) : "";
    } catch (e) {
      return "";
    }
  }

  function signInUrl() {
    var next = window.location.pathname + "#brochure-download";
    return "/signin?next=" + encodeURIComponent(next);
  }

  function setStatus(button, message) {
    var section = button.closest("[data-brochure-section]");
    var status = section ? section.querySelector("[data-brochure-status]") : null;
    if (status) status.textContent = message;
  }

  async function download(button) {
    var token = accessToken();
    if (!token) {
      window.location.assign(signInUrl());
      return;
    }
    var original = button.textContent;
    button.disabled = true;
    button.textContent = "Preparing brochure...";
    setStatus(button, "");
    try {
      var controller = new AbortController();
      var timer = window.setTimeout(function () { controller.abort(); }, 20000);
      var response;
      try {
        response = await fetch("/api/brochure", {
          headers: { Authorization: "Bearer " + token, Accept: "application/pdf" },
          cache: "no-store",
          signal: controller.signal,
        });
      } finally { window.clearTimeout(timer); }
      if (response.status === 401) {
        window.location.assign(signInUrl());
        return;
      }
      if (response.status === 429) {
        setStatus(button, "Too many download attempts just now. Please wait a minute and try again.");
        return;
      }
      if (response.status === 403) {
        setStatus(button, "Please verify your email address first. Open the verification email we sent, then return here to download the brochure.");
        return;
      }
      if (!response.ok) throw new Error("download failed");
      var blob = await response.blob();
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = "Payments-Training-Hub-Brochure.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      setStatus(button, "Your brochure download has started.");
    } catch (e) {
      setStatus(button, "The brochure could not be downloaded just now. Please try again.");
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  }

  document.querySelectorAll("[data-brochure-download]").forEach(function (button) {
    button.addEventListener("click", function () { download(button); });
  });
})();
