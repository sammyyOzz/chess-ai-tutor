import { Chessboard as ReactChessboard } from 'react-chessboard';

function Chessboard() {
  return (
    <div style={{ width: '100%', maxWidth: '600px' }}>
      <ReactChessboard 
        position="p2K2p1/6r1/2q2qq1/3k4/7K/7b/4Q3/2b4P" 
        onPieceClick={(piece) => console.log("piece clicked")} 
      />
    </div>
  );
}

export default Chessboard;