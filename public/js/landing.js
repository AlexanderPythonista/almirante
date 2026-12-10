(function () {
  // Menú móvil accesible
  const menuIcon = document.getElementById('menuIcon');
  const navLinks = document.getElementById('navLinks');
  if (menuIcon && navLinks) {
    menuIcon.addEventListener('click', () => {
      const expanded = navLinks.classList.toggle('show');
      menuIcon.setAttribute('aria-expanded', String(expanded));
    });
    navLinks.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        navLinks.classList.remove('show');
        menuIcon.setAttribute('aria-expanded', 'false');
      });
    });
  }

  class GalleryCarousel {
    constructor(groupEl) {
      this.groupEl = groupEl;
      this.carousel = groupEl.querySelector('.carousel');
      this.slides = Array.from(groupEl.querySelectorAll('.carousel-slide'));
      this.thumbs = Array.from(groupEl.querySelectorAll('.thumb-btn'));
      this.counterEl = groupEl.querySelector('.carousel-counter-badge');
      this.currentIndex = 0;
      this.total = this.slides.length;
      this.autoTimer = null;
      this.touchStartX = 0;

      if (!this.carousel || this.total === 0) return;
      this.init();
    }

    init() {
      const prevBtn = this.carousel.querySelector('.carousel-nav.prev');
      const nextBtn = this.carousel.querySelector('.carousel-nav.next');

      if (prevBtn) prevBtn.addEventListener('click', () => this.prev());
      if (nextBtn) nextBtn.addEventListener('click', () => this.next());

      this.thumbs.forEach((btn, idx) => {
        btn.addEventListener('click', () => this.goTo(idx));
      });

      this.carousel.addEventListener('mouseenter', () => this.stopAutoPlay());
      this.carousel.addEventListener('mouseleave', () => this.startAutoPlay());

      // Soporte táctil (swipe en móviles)
      this.carousel.addEventListener(
        'touchstart',
        (e) => {
          this.touchStartX = e.changedTouches[0].screenX;
        },
        { passive: true }
      );
      this.carousel.addEventListener(
        'touchend',
        (e) => {
          const diff = e.changedTouches[0].screenX - this.touchStartX;
          if (Math.abs(diff) > 45) {
            if (diff < 0) this.next();
            else this.prev();
          }
        },
        { passive: true }
      );

      this.updateCounter();
      this.startAutoPlay();
    }

    goTo(index) {
      if (index === this.currentIndex || index < 0 || index >= this.total) return;

      this.slides[this.currentIndex].classList.remove('active');
      if (this.thumbs[this.currentIndex]) {
        this.thumbs[this.currentIndex].classList.remove('active');
        this.thumbs[this.currentIndex].setAttribute('aria-current', 'false');
      }

      this.currentIndex = index;
      this.slides[this.currentIndex].classList.add('active');
      if (this.thumbs[this.currentIndex]) {
        this.thumbs[this.currentIndex].classList.add('active');
        this.thumbs[this.currentIndex].setAttribute('aria-current', 'true');
      }

      this.updateCounter();
    }

    updateCounter() {
      if (this.counterEl) {
        this.counterEl.textContent = `${this.currentIndex + 1} / ${this.total} fotos`;
      }
    }

    next() {
      this.goTo((this.currentIndex + 1) % this.total);
    }

    prev() {
      this.goTo((this.currentIndex - 1 + this.total) % this.total);
    }

    startAutoPlay() {
      this.stopAutoPlay();
      this.autoTimer = setInterval(() => this.next(), 4500);
    }

    stopAutoPlay() {
      if (this.autoTimer) {
        clearInterval(this.autoTimer);
        this.autoTimer = null;
      }
    }
  }

  // Solo iniciar autoplay cuando cada carrusel entra en pantalla (ahorra CPU/batería)
  const groups = document.querySelectorAll('.carousel-group');
  const instances = Array.from(groups).map((g) => new GalleryCarousel(g));

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const idx = Array.from(groups).indexOf(entry.target);
          const instance = instances[idx];
          if (!instance) return;
          if (entry.isIntersecting) instance.startAutoPlay();
          else instance.stopAutoPlay();
        });
      },
      { threshold: 0.25 }
    );
    groups.forEach((g) => observer.observe(g));
  }
})();
