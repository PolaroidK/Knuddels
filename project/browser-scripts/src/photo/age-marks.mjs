// Angegebene Minderjährigkeit farblich markieren.
import { photoAge } from './photo-data.mjs';

export function markUnderage(profileControl, albumControl) {
    for (const cell of document.querySelectorAll('.photo-underage')) cell.classList.remove('photo-underage');
    if (profileControl) for (const info of document.querySelectorAll('.user-info')) {
        const age = photoAge(info.textContent);
        if (age !== null && age < 18) info.closest('.photo_cell_line')?.classList.add('photo-underage');
    }
    if (albumControl) for (const info of document.querySelectorAll('.photo_content_wrapper .detaildata')) {
        const age = photoAge(info.textContent);
        if (age !== null && age < 18) info.parentElement.classList.add('photo-underage');
    }
}
