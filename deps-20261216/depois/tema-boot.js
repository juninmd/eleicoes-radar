let salvo = null;
try {
  salvo = localStorage.getItem("radar:tema");
} catch {}
const prefereClaro = typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: light)").matches;
const tema = salvo === "light" || salvo === "dark" ? salvo : prefereClaro ? "light" : "dark";
document.documentElement.dataset.theme = tema;
document.documentElement.style.colorScheme = tema;
document.querySelector('meta[name="theme-color"]')?.setAttribute("content", tema === "light" ? "#f4f2f9" : "#0f0b19");
