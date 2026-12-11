const number = new Intl.NumberFormat("en-US");
const date = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
});

class ParticipantNetworkReading extends HTMLElement {
  async refresh(directoryChanged = false) {
    if (!this.isConnected || document.visibilityState !== "visible") return;
    if (this.request) {
      this.refreshPending ||= directoryChanged;
      return;
    }
    const request = new AbortController();
    this.request = request;
    const deadline = window.setTimeout(() => request.abort(), 6000);
    const count = this.querySelector("[data-network-count]");
    const observedAt = this.querySelector("[data-network-observed-at]");
    const status = this.querySelector("[data-network-status]");

    try {
      const response = await fetch(this.dataset.participantNetwork, {
        credentials: "omit", cache: "no-store", signal: request.signal,
      });
      if (!response.ok) throw new Error("Directory count unavailable");
      const reading = await response.json();
      const observed = Date.parse(reading.observedAt);
      if (!Number.isSafeInteger(reading.count) || reading.count < 0 || !Number.isFinite(observed)) return;
      if (!this.isConnected || request.signal.aborted || observed < Date.parse(observedAt.dateTime)) return;
      const formattedCount = number.format(reading.count);
      if (count.textContent !== formattedCount) count.textContent = formattedCount;
      observedAt.dateTime = reading.observedAt;
      observedAt.textContent = date.format(observed) + " UTC";
      status.textContent = this.live ? "Live directory" : "Directory observation";
    } catch {
      if (this.isConnected && this.request === request) status.textContent = "Last available observation";
    } finally {
      window.clearTimeout(deadline);
      if (this.request === request) {
        this.request = undefined;
        const pending = this.refreshPending;
        this.refreshPending = false;
        if (pending) void this.refresh();
      }
    }
  }

  closeStream() {
    if (!this.stream) return;
    this.stream.close();
    this.stream = undefined;
    this.clearLiveStatus();
  }

  clearLiveStatus() {
    if (!this.live) return;
    this.live = false;
    const status = this.querySelector("[data-network-status]");
    if (status.textContent === "Live directory") status.textContent = "Directory observation";
  }

  openStream() {
    if (this.stream || !this.dataset.networkStream || typeof EventSource !== "function") return;
    const stream = new EventSource(this.dataset.networkStream);
    this.stream = stream;
    stream.onmessage = ({ data }) => {
      if (this.stream !== stream) return;
      let type;
      try {
        ({ type } = JSON.parse(data));
      } catch {
        return;
      }

      if (type === "unavailable") {
        this.closeStream();
        return;
      }
      if (type === "ready") this.live = true;
      if (["ready", "profile", "withdraw", "refresh"].includes(type)) void this.refresh(true);
    };
    stream.onerror = () => {
      if (this.stream !== stream) return;
      if (stream.readyState === EventSource.CLOSED) this.closeStream();
      else this.clearLiveStatus();
    };
  }

  update = () => {
    if (!this.isConnected || document.visibilityState !== "visible") {
      this.closeStream();
      return;
    }
    this.openStream();
    void this.refresh();
  };

  connectedCallback() {
    queueMicrotask(this.update);
    window.addEventListener("online", this.update);
    document.addEventListener("visibilitychange", this.update);
    this.timer = window.setInterval(this.update, 60_000);
  }

  disconnectedCallback() {
    this.closeStream();
    this.request?.abort();
    this.request = undefined;
    this.refreshPending = false;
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
