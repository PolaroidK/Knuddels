// Wählt genau einen fachlichen Texteditor aus.
window.HogAccessTexts = {
  render: function (root, state, tools) {
    if (state.contentArea === 'greetings') { HogAccessGreetingTexts.render(root, state, tools); }
    else { HogAccessResultTexts.render(root, state, tools); }
  }
};
