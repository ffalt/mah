import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { TILES } from '../../model/consts';
import { TutorialWelcomeComponent } from './tutorial-welcome.component';

describe('TutorialWelcomeComponent', () => {
	let component: TutorialWelcomeComponent;
	let fixture: ComponentFixture<TutorialWelcomeComponent>;

	beforeEach(async () =>
		TestBed.configureTestingModule({
			imports: [TutorialWelcomeComponent],
			providers: [provideTranslateService(), provideHttpClient(), provideHttpClientTesting()]
		})
			.compileComponents());

	beforeEach(() => {
		fixture = TestBed.createComponent(TutorialWelcomeComponent);
		component = fixture.componentInstance;
		fixture.detectChanges();
	});

	it('should emit only startEvent when the start button is clicked', () => {
		const start = vi.fn();
		const skip = vi.fn();
		component.startEvent.subscribe(start);
		component.skipEvent.subscribe(skip);

		(fixture.nativeElement.querySelector(':scope .welcome-start') as HTMLElement).click();

		expect(start).toHaveBeenCalledOnce();
		expect(skip).not.toHaveBeenCalled();
	});

	it('should emit only skipEvent when the skip button is clicked', () => {
		const start = vi.fn();
		const skip = vi.fn();
		component.startEvent.subscribe(start);
		component.skipEvent.subscribe(skip);

		(fixture.nativeElement.querySelector(':scope .welcome-skip') as HTMLElement).click();

		expect(skip).toHaveBeenCalledOnce();
		expect(start).not.toHaveBeenCalled();
	});

	it('should only show images every tileset provides', () => {
		const known = TILES.flat();
		for (const tile of component.tiles) {
			expect(known).toContain(tile.image);
		}
	});

	it('should highlight two tiles that match', () => {
		const pair = component.tiles.filter(tile => tile.pair);
		expect(pair).toHaveLength(2);
		expect(pair[0].image).toBe(pair[1].image);
	});
});
