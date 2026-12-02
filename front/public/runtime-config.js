// Sobrescrito no deploy quando necessario. Exemplo:
// window.__HOTEL_CONFIG__ = {
//   apiBaseUrls: "/api,https://hotel-gateway.onrender.com"
// };
window.__HOTEL_CONFIG__ = window.__HOTEL_CONFIG__ || { apiBaseUrls: "" };
