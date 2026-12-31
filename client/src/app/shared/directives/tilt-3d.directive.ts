import { Directive, ElementRef, HostListener, Input, inject } from '@angular/core';

@Directive({
  selector: '[appTilt3d]',
  standalone: true,
})
export class Tilt3dDirective {
  private readonly el = inject(ElementRef<HTMLElement>);

  @Input() tiltIntensity = 5;

  private canAnimate(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }
    if (typeof window.matchMedia === 'function') {
      if (
        window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        window.matchMedia('(pointer: coarse)').matches
      ) {
        return false;
      }
    }
    return true;
  }

  @HostListener('pointermove', ['$event'])
  onPointerMove(event: PointerEvent): void {
    if (event.pointerType === 'touch' || !this.canAnimate()) {
      return;
    }
    const element = this.el.nativeElement;
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }

    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const rotateY = (x - 0.5) * (this.tiltIntensity * 2);
    const rotateX = (0.5 - y) * (this.tiltIntensity * 2);

    element.style.setProperty('--glow-x', `${(x * 100).toFixed(1)}%`);
    element.style.setProperty('--glow-y', `${(y * 100).toFixed(1)}%`);
    element.style.transform = `perspective(1100px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateZ(4px)`;
  }

  @HostListener('pointerleave')
  onPointerLeave(): void {
    const element = this.el.nativeElement;
    element.style.transform = '';
    element.style.removeProperty('--glow-x');
    element.style.removeProperty('--glow-y');
  }
}
