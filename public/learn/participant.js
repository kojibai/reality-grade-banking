const number = new Intl.NumberFormat("en-US");
const date = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
});

class ParticipantNetworkReading extends HTMLElement {
  async refresh() {
    if (this.request || !this.isConnected || document.visibilityState !== "visible") return;
    const request = new AbortController();
    this.request = request;
    const deadline = window.setTimeout(() => request.abort(), 6000);
    const count = this.querySelector("[data-network-count]");
    const observedAt = this.querySelector("[data-network-observed-at]");
    const status = this.querySelector("[data-network-status]");

    try {
      const response = await fetch(this.dataset.participantNetwork, { credentials: "omit", signal: request.signal });
      if (!response.ok) throw new Error("Directory count unavailable");
      const reading = await response.json();
      const observed = Date.parse(reading.observedAt);
      if (!Number.isSafeInteger(reading.count) || reading.count < 0 || !Number.isFinite(observed)) return;
      if (!this.isConnected || observed < Date.parse(observedAt.dateTime)) return;
      count.textContent = number.format(reading.count);
      observedAt.dateTime = reading.observedAt;
      observedAt.textContent = date.format(observed) + " UTC";
      status.textContent = "Directory observation";
    } catch {
      if (this.isConnected) status.textContent = "Last available observation";
    } finally {
      window.clearTimeout(deadline);
      if (this.request === request) this.request = undefined;
    }
  }

  update = () => void this.refresh();

  connectedCallback() {
    queueMicrotask(this.update);
    window.addEventListener("online", this.update);
    document.addEventListener("visibilitychange", this.update);
    this.timer = window.setInterval(this.update, 60_000);
  }

  disconnectedCallback() {
    this.request?.abort();
    window.clearInterval(this.timer);
    window.removeEventListener("online", this.update);
    document.removeEventListener("visibilitychange", this.update);
  }
}

export function init() {
  if (!customElements.get("participant-network-reading")) {
    customElements.define("participant-network-reading", ParticipantNetworkReading);
  }
}

init();
