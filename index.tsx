
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);

try {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
} catch (error) {
  console.error("Error rendering React app:", error);
  const errorDiv = document.createElement('div');
  errorDiv.innerHTML = `<h1>Error de la aplicación</h1><p>Se ha producido un error al renderizar la aplicación. Compruebe la consola para más detalles.</p><pre>${error.stack}</pre>`;
  document.body.appendChild(errorDiv);
}
