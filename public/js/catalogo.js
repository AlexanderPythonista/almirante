(function () {
  const TALLAS = ['XS', 'S', 'M', 'L', 'XL'];
  const WHATSAPP_NUMBER = '584141234567';
  const CART_STORAGE_KEY = 'liceo_catalogo_carrito_v1';

  let productos = [];
  let activeFilter = 'todos';
  let searchQuery = '';
  let carrito = loadCart();

  function loadCart() {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(carrito));
    } catch {
      // Ignorar si almacenamiento privado está bloqueado
    }
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[m]));
  }

  function getStockClass(stock) {
    if (stock <= 5) return 'stock-low';
    if (stock <= 15) return 'stock-medium';
    return 'stock-high';
  }

  function getCategoryLabel(cat) {
    if (cat === 'uniforme') return 'Uniforme';
    if (cat === 'libro') return 'Libro';
    return 'Accesorio';
  }

  function renderProductMedia(p) {
    if (p.es_imagen) {
      const src = escapeHtml(p.imagen);
      const alt = escapeHtml(p.nombre);
      return `<img src="${src}" alt="${alt}" loading="lazy" decoding="async" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';"><span class="fallback"><i class="fas fa-tshirt"></i></span>`;
    }
    const iconClass = escapeHtml(p.imagen || 'fas fa-box');
    return `<i class="${iconClass} product-icon" aria-hidden="true"></i>`;
  }

  function renderProducts() {
    const grid = document.getElementById('productsGrid');
    if (!grid) return;

    const filtered = productos.filter((p) => {
      const matchesCat = activeFilter === 'todos' || p.categoria === activeFilter;
      const matchesSearch =
        !searchQuery || p.nombre.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesSearch;
    });

    if (filtered.length === 0) {
      grid.innerHTML =
        '<div style="grid-column:1/-1; text-align:center; padding:2rem;">No se encontraron productos para este filtro.</div>';
      return;
    }

    grid.innerHTML = filtered
      .map((p) => {
        const stockClass = getStockClass(p.stock);
        const stockText = p.stock > 0 ? `${p.stock} disponibles` : 'Agotado';
        const tallaBtns = TALLAS.map(
          (t) => `<button type="button" class="talla-btn" data-talla="${t}">${t}</button>`
        ).join('');

        return `
          <article class="product-card" data-id="${p.id}">
            <div class="product-image">${renderProductMedia(p)}</div>
            <div class="product-content">
              <span class="product-category">${getCategoryLabel(p.categoria)}</span>
              <h2 class="product-title">${escapeHtml(p.nombre)}</h2>
              <div class="product-price">$${p.precio.toFixed(2)}</div>
              <div class="product-stock ${stockClass}">
                <span class="stock-indicator"></span> ${stockText}
              </div>
              <div class="product-actions">
                <button type="button" class="btn-add-cart" data-id="${p.id}" ${p.stock <= 0 ? 'disabled' : ''}>
                  <i class="fas fa-cart-plus"></i> ${p.stock > 0 ? 'Añadir' : 'Agotado'}
                </button>
                <a href="https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                  `Hola, me interesa: ${p.nombre} - $${p.precio.toFixed(2)}`
                )}" class="btn-whatsapp" target="_blank" rel="noopener noreferrer" aria-label="Consultar por WhatsApp">
                  <i class="fab fa-whatsapp"></i>
                </a>
              </div>
              <div class="talla-selector">${tallaBtns}</div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function updateCartDisplay() {
    const cartCountEl = document.getElementById('cartCount');
    const cartItemsEl = document.getElementById('cartItems');
    const cartSummaryEl = document.getElementById('cartSummary');

    const totalItems = carrito.reduce((sum, item) => sum + item.quantity, 0);
    if (cartCountEl) cartCountEl.textContent = totalItems;

    if (!cartItemsEl || !cartSummaryEl) return;

    if (carrito.length === 0) {
      cartItemsEl.innerHTML =
        '<p style="text-align: center; color: var(--gray-500); padding: 2rem;">Tu carrito está vacío</p>';
      cartSummaryEl.style.display = 'none';
      return;
    }

    let subtotal = 0;
    cartItemsEl.innerHTML = carrito
      .map((item) => {
        const prod = productos.find((p) => p.id === item.id);
        if (!prod) return '';
        subtotal += prod.precio * item.quantity;

        const mediaHtml = prod.es_imagen
          ? `<img src="${escapeHtml(prod.imagen)}" alt="${escapeHtml(prod.nombre)}">`
          : `<i class="${escapeHtml(prod.imagen || 'fas fa-box')}" style="font-size:1.5rem;color:#0a2f6c;"></i>`;

        return `
          <div class="cart-item" data-id="${prod.id}" data-talla="${escapeHtml(item.talla)}">
            <div class="cart-item-image">${mediaHtml}</div>
            <div class="cart-item-info">
              <div class="cart-item-title">${escapeHtml(prod.nombre)}</div>
              <div class="cart-item-price">$${prod.precio.toFixed(2)}</div>
              <div class="cart-item-talla"><strong>Talla / Variante:</strong> ${escapeHtml(item.talla)}</div>
              <div class="cart-item-quantity">
                Cantidad:
                <button type="button" class="quantity-btn dec" data-id="${prod.id}" data-talla="${escapeHtml(item.talla)}">-</button>
                <span class="item-qty">${item.quantity}</span>
                <button type="button" class="quantity-btn inc" data-id="${prod.id}" data-talla="${escapeHtml(item.talla)}">+</button>
                <button type="button" class="quantity-btn remove" data-id="${prod.id}" data-talla="${escapeHtml(item.talla)}" style="background: var(--danger); color: white; border-color: var(--danger); margin-left: 0.75rem;" aria-label="Eliminar">
                  <i class="fas fa-trash"></i>
                </button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    document.getElementById('subtotal').textContent = `$${subtotal.toFixed(2)}`;
    document.getElementById('total').textContent = `$${subtotal.toFixed(2)}`;
    cartSummaryEl.style.display = 'block';
  }

  function showToast(message) {
    const toast = document.createElement('div');
    toast.style.cssText =
      'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#0f172a;color:white;padding:0.85rem 1.6rem;border-radius:40px;font-weight:600;z-index:3000;box-shadow:0 10px 30px rgba(0,0,0,0.3);';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2200);
  }

  function addToCart(productId, talla) {
    const product = productos.find((p) => p.id === productId);
    if (!product || product.stock <= 0) return;

    const existing = carrito.find((i) => i.id === productId && i.talla === talla);
    if (existing) {
      if (existing.quantity >= product.stock) {
        alert(`Solo hay ${product.stock} unidades disponibles de "${product.nombre}".`);
        return;
      }
      existing.quantity += 1;
    } else {
      carrito.push({ id: productId, talla, quantity: 1 });
    }

    saveCart();
    updateCartDisplay();
    showToast(`Añadido: ${product.nombre}${talla !== 'Única' ? ` - Talla ${talla}` : ''}`);
  }

  async function cargarProductos() {
    const grid = document.getElementById('productsGrid');
    try {
      const response = await fetch('/api/productos');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      productos = data.map((p) => ({ ...p, precio: parseFloat(p.precio) }));
      renderProducts();
      updateCartDisplay();
    } catch (error) {
      if (grid) {
        grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; color:#dc2626; padding:2rem;">Error al cargar productos: ${escapeHtml(error.message)}</div>`;
      }
    }
  }

  // Delegación de eventos en el catálogo y carrito
  document.addEventListener('click', (e) => {
    const addBtn = e.target.closest('.btn-add-cart');
    if (addBtn) {
      const card = addBtn.closest('.product-card');
      const productId = parseInt(card.dataset.id, 10);
      const prod = productos.find((p) => p.id === productId);
      if (prod && prod.categoria === 'accesorio') {
        addToCart(productId, 'Única');
        return;
      }
      document.querySelectorAll('.product-card.expanded').forEach((c) => {
        if (c !== card) c.classList.remove('expanded');
      });
      card.classList.toggle('expanded');
      return;
    }

    const tallaBtn = e.target.closest('.talla-btn');
    if (tallaBtn) {
      const card = tallaBtn.closest('.product-card');
      addToCart(parseInt(card.dataset.id, 10), tallaBtn.dataset.talla);
      card.classList.remove('expanded');
      return;
    }

    if (!e.target.closest('.product-card')) {
      document.querySelectorAll('.product-card.expanded').forEach((c) => c.classList.remove('expanded'));
    }

    const qtyBtn = e.target.closest('.quantity-btn');
    if (qtyBtn && qtyBtn.closest('#cartItems')) {
      const productId = parseInt(qtyBtn.dataset.id, 10);
      const talla = qtyBtn.dataset.talla;
      const idx = carrito.findIndex((i) => i.id === productId && i.talla === talla);
      if (idx === -1) return;

      if (qtyBtn.classList.contains('dec')) {
        if (carrito[idx].quantity > 1) carrito[idx].quantity -= 1;
        else carrito.splice(idx, 1);
      } else if (qtyBtn.classList.contains('inc')) {
        const prod = productos.find((p) => p.id === productId);
        if (prod && carrito[idx].quantity < prod.stock) carrito[idx].quantity += 1;
        else alert('Stock máximo alcanzado');
      } else if (qtyBtn.classList.contains('remove')) {
        carrito.splice(idx, 1);
      }

      saveCart();
      updateCartDisplay();
    }
  });

  document.querySelectorAll('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.dataset.filter;
      renderProducts();
    });
  });

  const searchInput = document.getElementById('searchProduct');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim();
      renderProducts();
    });
  }

  const cartModal = document.getElementById('cartModal');
  const checkoutModal = document.getElementById('checkoutModal');

  document.getElementById('cartBtn')?.addEventListener('click', () => cartModal?.classList.add('show'));
  document.getElementById('closeCart')?.addEventListener('click', () => cartModal?.classList.remove('show'));
  document.getElementById('closeCheckout')?.addEventListener('click', () => checkoutModal?.classList.remove('show'));

  document.getElementById('checkoutBtn')?.addEventListener('click', () => {
    if (carrito.length === 0) {
      alert('Agrega productos al carrito primero.');
      return;
    }
    cartModal?.classList.remove('show');
    checkoutModal?.classList.add('show');
  });

  document.querySelectorAll('.cart-modal').forEach((modal) => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('show');
    });
  });

  document.getElementById('checkoutForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const formData = {
      firstName: document.getElementById('firstName').value.trim(),
      secondName: document.getElementById('secondName').value.trim(),
      firstLastname: document.getElementById('firstLastname').value.trim(),
      secondLastname: document.getElementById('secondLastname').value.trim(),
      cedula: document.getElementById('cedula').value.trim(),
      phone: document.getElementById('phone').value.trim(),
      address: document.getElementById('address').value.trim(),
    };

    if (!formData.firstName || !formData.firstLastname || !formData.cedula || !formData.phone || !formData.address) {
      alert('Por favor completa todos los campos obligatorios (*).');
      return;
    }

    const subtotal = carrito.reduce((sum, item) => {
      const prod = productos.find((p) => p.id === item.id);
      return sum + (prod ? prod.precio * item.quantity : 0);
    }, 0);

    const itemsList = carrito
      .map((item) => {
        const prod = productos.find((p) => p.id === item.id);
        return prod
          ? `• ${prod.nombre} (${item.talla}) - Cant: ${item.quantity} - $${(prod.precio * item.quantity).toFixed(2)}`
          : '';
      })
      .filter(Boolean)
      .join('\n');

    const mensaje =
      `🏫 *PEDIDO OFICIAL - U.E.P. ALMIRANTE JOSÉ PRUDENCIO PADILLA*\n\n` +
      `👤 *DATOS DEL CLIENTE:*\n` +
      `Nombre: ${formData.firstName} ${formData.secondName} ${formData.firstLastname} ${formData.secondLastname}\n` +
      `Cédula: ${formData.cedula}\n` +
      `Teléfono: ${formData.phone}\n` +
      `Dirección: ${formData.address}\n\n` +
      `🛒 *DETALLE DEL PEDIDO:*\n${itemsList}\n\n` +
      `💰 *TOTAL: $${subtotal.toFixed(2)}*\n\n` +
      `📱 Por favor confirma disponibilidad y tiempo de entrega.`;

    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(mensaje)}`, '_blank', 'noopener,noreferrer');

    carrito = [];
    saveCart();
    updateCartDisplay();
    checkoutModal?.classList.remove('show');
    document.getElementById('checkoutForm').reset();
    showToast('Pedido generado correctamente');
  });

  cargarProductos();
})();
