document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const boardElement = document.getElementById('board');
    const statusElement = document.getElementById('status');
    const resetButton = document.getElementById('reset-button');
    const whiteCapturedElement = document.getElementById('white-captured');
    const blackCapturedElement = document.getElementById('black-captured');
    const promotionBox = document.getElementById('promotion-box');

    // Game Constants
    const PIECES = {
        'w': { 'k': '♔', 'q': '♕', 'r': '♖', 'b': '♗', 'n': '♘', 'p': '♙' },
        'b': { 'k': '♚', 'q': '♛', 'r': '♜', 'b': '♝', 'n': '♞', 'p': '♟' }
    };
    const PIECE_VALUES = { 'q': 9, 'r': 5, 'b': 3, 'n': 3, 'p': 1, 'k': 1000 };
    const initialBoard = [
        ['br', 'bn', 'bb', 'bq', 'bk', 'bb', 'bn', 'br'],
        ['bp', 'bp', 'bp', 'bp', 'bp', 'bp', 'bp', 'bp'],
        [null, null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null, null],
        [null, null, null, null, null, null, null, null],
        ['wp', 'wp', 'wp', 'wp', 'wp', 'wp', 'wp', 'wp'],
        ['wr', 'wn', 'wb', 'wq', 'wk', 'wb', 'wn', 'wr']
    ];

    // Game State
    let boardState;
    let currentPlayer;
    let selectedPiece;
    let legalMoves;
    let isGameOver;
    let capturedPieces;
    let promotionMove;
    let castlingRights;
    let enPassantTarget;

    function initGame() {
        boardState = JSON.parse(JSON.stringify(initialBoard)); // Deep copy
        currentPlayer = 'w';
        selectedPiece = null;
        legalMoves = [];
        isGameOver = false;
        capturedPieces = { 'w': [], 'b': [] };
        promotionMove = null;
        castlingRights = { w: { k: true, q: true }, b: { k: true, q: true } };
        enPassantTarget = null;

        renderBoard();
        updateStatus("White's Turn");
        whiteCapturedElement.innerHTML = '';
        blackCapturedElement.innerHTML = '';
        promotionBox.classList.add('hidden');
    }

    function renderBoard() {
        boardElement.innerHTML = '';
        let kingInCheckPos = null;
        if (isKingInCheck(currentPlayer, boardState)) {
            kingInCheckPos = findKing(currentPlayer, boardState);
        }

        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const square = document.createElement('div');
                square.classList.add('square', (r + c) % 2 === 0 ? 'light' : 'dark');
                square.dataset.row = r;
                square.dataset.col = c;

                const pieceStr = boardState[r][c];
                if (pieceStr) {
                    const color = pieceStr[0];
                    const type = pieceStr[1];
                    const pieceElement = document.createElement('div');
                    pieceElement.classList.add('piece', color === 'w' ? 'white' : 'black');
                    pieceElement.textContent = PIECES[color][type];
                    square.appendChild(pieceElement);
                }

                if (kingInCheckPos && kingInCheckPos.row === r && kingInCheckPos.col === c) {
                    square.classList.add('check');
                }

                boardElement.appendChild(square);
            }
        }

        if (selectedPiece) {
            const selectedSquare = boardElement.querySelector(`[data-row='${selectedPiece.row}'][data-col='${selectedPiece.col}']`);
            if(selectedSquare) selectedSquare.classList.add('selected');

            legalMoves.forEach(move => {
                const moveSquare = boardElement.querySelector(`[data-row='${move.to.row}'][data-col='${move.to.col}']`);
                if (moveSquare) {
                    const dot = document.createElement('div');
                    dot.classList.add('legal-move-dot');
                    moveSquare.appendChild(dot);
                }
            });
        }
    }

    function handleSquareClick(event) {
        if (isGameOver || currentPlayer === 'b') return;
        const square = event.target.closest('.square');
        if (!square) return;

        const row = parseInt(square.dataset.row);
        const col = parseInt(square.dataset.col);

        if (selectedPiece) {
            const move = legalMoves.find(m => m.to.row === row && m.to.col === col);
            if (move) {
                makeMove(move);
            } else {
                selectedPiece = null;
                legalMoves = [];
                renderBoard();
            }
        } else {
            const pieceStr = boardState[row][col];
            if (pieceStr && pieceStr[0] === currentPlayer) {
                selectedPiece = { row, col, piece: pieceStr };
                legalMoves = getLegalMovesForPiece(row, col, boardState);
                renderBoard();
            }
        }
    }

    function makeMove(move) {
        const { from, to, capture, special } = move;
        const piece = boardState[from.row][from.col];

        // Handle capture
        if (capture) {
            const capturedPiece = boardState[to.row][to.col] || (special === 'enpassant' ? boardState[from.row][to.col] : null);
            if (capturedPiece) {
                const color = capturedPiece[0];
                capturedPieces[color].push(capturedPiece);
            }
        }

        // Update board state
        boardState[to.row][to.col] = piece;
        boardState[from.row][from.col] = null;

        // Handle special moves
        if (special === 'enpassant') {
            boardState[from.row][to.col] = null;
        }
        if (special === 'castling') {
            if (to.col === 6) { // Kingside
                boardState[from.row][5] = boardState[from.row][7];
                boardState[from.row][7] = null;
            } else { // Queenside
                boardState[from.row][3] = boardState[from.row][0];
                boardState[from.row][0] = null;
            }
        }

        // Update castling rights
        const pieceType = piece[1];
        if (pieceType === 'k') {
            castlingRights[currentPlayer].k = false;
            castlingRights[currentPlayer].q = false;
        }
        if (pieceType === 'r') {
            if (from.col === 0) castlingRights[currentPlayer].q = false;
            if (from.col === 7) castlingRights[currentPlayer].k = false;
        }

        // Set en passant target
        if (pieceType === 'p' && Math.abs(from.row - to.row) === 2) {
            enPassantTarget = { row: (from.row + to.row) / 2, col: from.col };
        } else {
            enPassantTarget = null;
        }

        // Handle promotion
        if (special === 'promotion') {
            promotionMove = move;
            promotionBox.style.flexDirection = currentPlayer === 'w' ? 'column' : 'column-reverse';
            promotionBox.classList.remove('hidden');
            return; // Wait for user to select a piece
        }

        switchPlayer();
    }

    function completePromotion(pieceType) {
        const { to } = promotionMove;
        boardState[to.row][to.col] = currentPlayer + pieceType;
        promotionBox.classList.add('hidden');
        promotionMove = null;
        switchPlayer();
    }

    function switchPlayer() {
        selectedPiece = null;
        legalMoves = [];
        currentPlayer = (currentPlayer === 'w') ? 'b' : 'w';
        
        renderBoard();
        renderCapturedPieces();
        
        const endState = getEndOfGameSate(boardState);
        if(endState.isEnd) {
            isGameOver = true;
            updateStatus(endState.message);
            return;
        }

        updateStatus(`${currentPlayer === 'w' ? 'White' : 'Black'}'s Turn`);

        if (currentPlayer === 'b') {
            setTimeout(makeAIMove, 500);
        }
    }

    function updateStatus(message) {
        if (isKingInCheck(currentPlayer, boardState) && !isGameOver) {
            statusElement.textContent = `Check! ${message}`;
        } else {
            statusElement.textContent = message;
        }
    }

    function renderCapturedPieces() {
        whiteCapturedElement.innerHTML = capturedPieces.b.map(p => `<div>${PIECES.b[p[1]]}</div>`).join('');
        blackCapturedElement.innerHTML = capturedPieces.w.map(p => `<div>${PIECES.w[p[1]]}</div>`).join('');
    }

    // --- Move Generation ---
    function getLegalMovesForPiece(row, col, currentBoard) {
        const piece = currentBoard[row][col];
        if (!piece) return [];

        const pseudoLegalMoves = getPseudoLegalMoves(row, col, currentBoard);

        // Filter out moves that leave the king in check
        return pseudoLegalMoves.filter(move => {
            const tempBoard = JSON.parse(JSON.stringify(currentBoard));
            // Simulate the move
            tempBoard[move.to.row][move.to.col] = tempBoard[move.from.row][move.from.col];
            tempBoard[move.from.row][move.from.col] = null;
            if (move.special === 'enpassant') {
                tempBoard[move.from.row][move.to.col] = null;
            }
            return !isKingInCheck(piece[0], tempBoard);
        });
    }

    function getPseudoLegalMoves(row, col, board) {
        const piece = board[row][col];
        const color = piece[0];
        const type = piece[1];
        let moves = [];

        const addMove = (toRow, toCol, special = null) => {
            if (toRow < 0 || toRow >= 8 || toCol < 0 || toCol >= 8) return;
            const target = board[toRow][toCol];
            if (target && target[0] === color) return null; // Can't capture own piece

            const move = { from: { row, col }, to: { row: toRow, col: toCol }, capture: !!target, special };
            if (type === 'p' && (toRow === 0 || toRow === 7)) {
                move.special = 'promotion';
            }
            moves.push(move);
            return !target; // Return true if the path is clear
        };

        switch (type) {
            case 'p': // Pawn
                const dir = color === 'w' ? -1 : 1;
                const startRow = color === 'w' ? 6 : 1;
                // Forward 1
                if (!board[row + dir][col]) {
                    addMove(row + dir, col);
                    // Forward 2 from start
                    if (row === startRow && !board[row + 2 * dir][col]) {
                        addMove(row + 2 * dir, col);
                    }
                }
                // Capture
                for (let dCol of [-1, 1]) {
                    const newCol = col + dCol;
                    if (newCol >= 0 && newCol < 8) {
                        const target = board[row + dir][newCol];
                        if (target && target[0] !== color) {
                            addMove(row + dir, newCol);
                        }
                        // En passant
                        if (enPassantTarget && enPassantTarget.row === row + dir && enPassantTarget.col === newCol) {
                            addMove(row + dir, newCol, 'enpassant');
                        }
                    }
                }
                break;
            case 'n': // Knight
                const knightMoves = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
                knightMoves.forEach(([dr, dc]) => addMove(row + dr, col + dc));
                break;
            case 'r': // Rook
            case 'b': // Bishop
            case 'q': // Queen
                const dirs = {
                    'r': [[-1, 0], [1, 0], [0, -1], [0, 1]],
                    'b': [[-1, -1], [-1, 1], [1, -1], [1, 1]],
                    'q': [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]
                }[type];
                dirs.forEach(([dr, dc]) => {
                    for (let i = 1; i < 8; i++) {
                        if (!addMove(row + i * dr, col + i * dc)) break;
                    }
                });
                break;
            case 'k': // King
                for (let dr = -1; dr <= 1; dr++) {
                    for (let dc = -1; dc <= 1; dc++) {
                        if (dr === 0 && dc === 0) continue;
                        addMove(row + dr, col + dc);
                    }
                }
                // Castling
                if (castlingRights[color].k && !board[row][5] && !board[row][6] && !isSquareAttacked(row, 4, color, board) && !isSquareAttacked(row, 5, color, board)) {
                    addMove(row, 6, 'castling');
                }
                if (castlingRights[color].q && !board[row][1] && !board[row][2] && !board[row][3] && !isSquareAttacked(row, 4, color, board) && !isSquareAttacked(row, 3, color, board)) {
                    addMove(row, 2, 'castling');
                }
                break;
        }
        return moves;
    }

    function isKingInCheck(kingColor, board) {
        const kingPos = findKing(kingColor, board);
        if (!kingPos) return false; // Should not happen
        return isSquareAttacked(kingPos.row, kingPos.col, kingColor, board);
    }

    function findKing(kingColor, board) {
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (board[r][c] === kingColor + 'k') {
                    return { row: r, col: c };
                }
            }
        }
        return null;
    }

    function isSquareAttacked(row, col, byColor, board) {
        const opponentColor = byColor === 'w' ? 'b' : 'w';
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const piece = board[r][c];
                if (piece && piece[0] === opponentColor) {
                    const moves = getPseudoLegalMoves(r, c, board);
                    if (moves.some(m => m.to.row === row && m.to.col === col)) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    function getAllLegalMoves(playerColor, board) {
        let allMoves = [];
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const piece = board[r][c];
                if (piece && piece[0] === playerColor) {
                    const moves = getLegalMovesForPiece(r, c, board);
                    allMoves.push(...moves);
                }
            }
        }
        return allMoves;
    }

    function getEndOfGameSate(board) {
        const allMoves = getAllLegalMoves(currentPlayer, board);
        if (allMoves.length > 0) return { isEnd: false };

        if (isKingInCheck(currentPlayer, board)) {
            return { isEnd: true, message: `Checkmate! ${currentPlayer === 'w' ? 'Black' : 'White'} wins.` };
        } else {
            return { isEnd: true, message: "Stalemate! It's a draw." };
        }
    }

    // --- AI Logic ---
    function makeAIMove() {
        const allMoves = getAllLegalMoves('b', boardState);
        if (allMoves.length === 0) return;

        let bestMove = null;
        let maxScore = -Infinity;

        allMoves.forEach(move => {
            let score = 0;
            if (move.capture) {
                const capturedPiece = boardState[move.to.row][move.to.col];
                score = PIECE_VALUES[capturedPiece[1]] || 0;
            }
            // Add a small random factor to avoid repetitive moves
            score += Math.random() * 0.1;

            if (score > maxScore) {
                maxScore = score;
                bestMove = move;
            }
        });
        
        if(!bestMove) {
            bestMove = allMoves[Math.floor(Math.random() * allMoves.length)];
        }

        makeMove(bestMove);
    }

    // --- Event Listeners ---
    boardElement.addEventListener('click', handleSquareClick);
    resetButton.addEventListener('click', initGame);
    document.querySelectorAll('.promotion-piece').forEach(p => {
        p.addEventListener('click', (e) => {
            const pieceType = e.target.dataset.piece;
            completePromotion(pieceType);
        });
    });

    // --- Initial Start ---
    initGame();
});