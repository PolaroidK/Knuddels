// Bearbeitungs- und Weiterleitungsformulare erkennen.

export function getWarningArea($form)
{
    var $areas = $form?.find('textarea[name="comment"]').filter(function() { return !$(this).closest('.modal').length; });
    if($areas?.length === 1) return $areas;
    $areas = $('#content textarea[name="comment"]').filter(function() { return !$(this).closest('.modal').length && $(this).is(':visible'); });
    return $areas.length === 1 ? $areas : $();
}

export function isForwardingForm($form)
{
    return $form.find('input[type="submit"], button').filter(function() {
        return /weiterleit/i.test($(this).is('input') ? $(this).val() : $(this).text());
    }).length > 0;
}
