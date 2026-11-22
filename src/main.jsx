import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { ProductProvider } from './context/ProductContext.jsx'
import { InventoryProvider } from './context/InventoryContext.jsx'
import { SalesProvider } from './context/SalesContext.jsx'
import { SupplierProvider } from './context/SupplierContext.jsx'
import { SettingsProvider } from './context/SettingsContext.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ProductProvider>
          <InventoryProvider>
            <SalesProvider>
              <SupplierProvider>
                <SettingsProvider>
                  <App />
                </SettingsProvider>
              </SupplierProvider>
            </SalesProvider>
          </InventoryProvider>
        </ProductProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
)
