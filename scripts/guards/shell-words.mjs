function closingParenthesis(source, open) {
  let depth = 0
  for (let index = open; index < source.length; index++) {
    const character = source[index]
    if (character === '\\') index++
    else if (character === "'") index = endOf(source, "'", index)
    else if (character === '(') depth++
    else if (character === ')' && --depth === 0) return index
  }
  return source.length
}

function endOf(source, mark, from) {
  const end = source.indexOf(mark, from + 1)
  return end < 0 ? source.length : end
}

export function isShell(word) {
  return /(^|\/)(ba|z|da|k)?sh$/.test(word)
}

function heredocBodies(source, newline, delimiters) {
  const bodies = []
  let index = newline
  for (const delimiter of delimiters) {
    const lines = source.slice(index + 1).split('\n')
    const last = lines.findIndex((line) => line.trim() === delimiter)
    bodies.push(lines.slice(0, last < 0 ? lines.length : last).join('\n'))
    index = last < 0 ? source.length : index + lines.slice(0, last + 1).join('\n').length + 1
  }
  return { index, bodies }
}

export function commands(source) {
  const found = []
  let words = []
  let word = null
  let heredocs = []
  let shellOnLine = false
  const add = (text) => {
    word = (word ?? '') + text
  }
  const endWord = () => {
    if (word !== null) words.push(word)
    if (word !== null && isShell(word)) shellOnLine = true
    word = null
  }
  const endCommand = () => {
    endWord()
    if (words.length > 0) found.push(words)
    words = []
  }
  const substitution = (from, to) => {
    found.push(...commands(source.slice(from, to)))
    add('$()')
    return to
  }

  for (let index = 0; index < source.length; index++) {
    const character = source[index]
    const next = source[index + 1]
    if (character === '\\') {
      if (next !== '\n') add(next ?? '')
      index++
    } else if (character === "'") {
      const end = endOf(source, "'", index)
      add(source.slice(index + 1, end))
      index = end
    } else if (character === '"') {
      add('')
      for (index++; index < source.length && source[index] !== '"'; index++) {
        if (source[index] === '\\') add(source[++index] ?? '')
        else if (source[index] === '`') index = substitution(index + 1, endOf(source, '`', index))
        else if (source[index] === '$' && source[index + 1] === '(')
          index = substitution(index + 2, closingParenthesis(source, index + 1))
        else add(source[index])
      }
    } else if (character === '$' && next === '(') {
      index = substitution(index + 2, closingParenthesis(source, index + 1))
    } else if (character === '`') {
      index = substitution(index + 1, endOf(source, '`', index))
    } else if (character === '#' && word === null) {
      index = endOf(source, '\n', index) - 1
    } else if (character === '<' && next === '<' && source[index + 2] !== '<') {
      const heredoc = /^<<-?[ \t]*(["']?)([^\s"'<>|;&()]+)\1/.exec(source.slice(index))
      endWord()
      if (heredoc) heredocs.push(heredoc[2])
      index += heredoc ? heredoc[0].length - 1 : 1
    } else if (character === '\n') {
      endCommand()
      const after = heredocBodies(source, index, heredocs)
      if (shellOnLine) for (const body of after.bodies) found.push(...commands(body))
      index = after.index
      heredocs = []
      shellOnLine = false
    } else if (';&|()'.includes(character)) endCommand()
    else if (character === '<' || character === '>' || /\s/.test(character)) endWord()
    else add(character)
  }
  endCommand()
  return found
}
