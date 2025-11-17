import React, { useState } from "react";
import StockForm from "./components/StockForm";
import StockResults from "./components/StockResults";
import "./App.css";

function App() {
  const [stocks, setStocks] = useState([]);
  const [loading, setLoading] = useState(false);

  const handleAddStock = async (stockSymbol) => {
    setLoading(true);
    try {
      // Simulate fetching stock data (replace with API if available)
      const newStock = {
        symbol: stockSymbol.toUpperCase(),
        price: (Math.random() * 1000).toFixed(2),
        date: new Date().toLocaleDateString(),
      };
      setStocks((prev) => [newStock, ...prev]);
    } catch (error) {
      console.error("Error fetching stock data:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app">
      <h1>Dhandho Investor Decision Lab</h1>
      <StockForm onAddStock={handleAddStock} loading={loading} />
      <StockResults stocks={stocks} />
    </div>
  );
}

export default App;
