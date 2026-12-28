import { Component, computed, inject, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { tileImageCut, tileImagePos } from '../../model/tilesets';
import { AppService } from '../../service/app.service';
import { IconHintComponent } from '../icons/icon-hint.component';
import { IconLogoComponent } from '../icons/icon-logo.component';
import { IconOkComponent } from '../icons/icon-ok.component';
import { IconRightComponent } from '../icons/icon-right.component';
import { ImageSetLoaderComponent } from '../image-set-loader/image-set-loader.component';

interface WelcomeTile {
	image: string;
	pair: boolean;
	transform: string;
}

@Component({
	selector: 'app-tutorial-welcome',
	templateUrl: './tutorial-welcome.component.html',
	styleUrls: ['./tutorial-welcome.component.scss'],
	imports: [TranslatePipe, ImageSetLoaderComponent, IconHintComponent, IconLogoComponent, IconOkComponent, IconRightComponent]
})
export class TutorialWelcomeComponent {
	readonly startEvent = output();
	readonly skipEvent = output();
	readonly app = inject(AppService);

	readonly tiles: ReadonlyArray<WelcomeTile> = [
		{ image: 't_ba1', pair: false, transform: 'translate(62 88) rotate(-16) scale(0.82) translate(-37.5 -50)' },
		{ image: 't_do1', pair: false, transform: 'translate(198 88) rotate(16) scale(0.82) translate(-37.5 -50)' },
		{ image: 't_dr_green', pair: false, transform: 'translate(130 68) scale(0.82) translate(-37.5 -50)' },
		{ image: 't_dr_red', pair: true, transform: 'translate(88 158) rotate(-6) translate(-37.5 -50)' },
		{ image: 't_dr_red', pair: true, transform: 'translate(172 158) rotate(6) translate(-37.5 -50)' }
	];

	readonly imagePos = computed(() => tileImagePos(this.app.settings.tileset()));
	readonly imageCut = computed(() => tileImageCut(this.app.settings.tileset()));
}
