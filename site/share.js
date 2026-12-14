// The [share] button on a post. Without this file it is a plain e-mail link. With it, phones and
// computers that have a share sheet open it; anywhere else the link is copied to the clipboard.
for (const button of document.querySelectorAll('a.share')) {
  button.addEventListener('click', async (event) => {
    const { url, title, copied } = button.dataset;
    if (navigator.share) {
      event.preventDefault();
      try { await navigator.share({ title, url }); } catch { /* closed without sharing */ }
    } else if (navigator.clipboard) {
      event.preventDefault();
      await navigator.clipboard.writeText(url);
      const label = button.textContent;
      button.textContent = copied;
      setTimeout(() => { button.textContent = label; }, 2000);
    }
  });
}
