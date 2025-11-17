import React, { useState } from "react";

function StockForm({ onAddStock, loading }) {
  const [symbol, setSymbol] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (symbol.trim() === "") return;
    onAddStock(symbol);
    setSymbol("");
  };

  return (
    <form onSubmit={handleSubmit} className="stock-form">
      <input
        type="text"
        placeholder="Enter Stock Symbol (e.g., RIL)"
        value={symbol}
        onChange={(e) => setSymbol(e.target.value)}
      />
      <button type="submit" disabled={loading}>
        {loading ? "Adding..." : "Add Stock"}
      </button>
    </form>
  );
}

export default StockForm;
