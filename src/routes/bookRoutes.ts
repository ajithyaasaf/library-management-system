import { Router, Request, Response } from 'express';
import {
  createBook,
  deleteBook,
  findBookByIsbn,
  queryBooks,
  updateBook,
} from '../db/dbManager';
import {
  AuthenticatedRequest,
  authenticateToken,
  requireAdmin,
} from '../middleware/auth';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const { search, category, author, department, availability } = req.query;
    const books = await queryBooks({
      search: typeof search === 'string' ? search : undefined,
      category: typeof category === 'string' ? category : undefined,
      author: typeof author === 'string' ? author : undefined,
      department: typeof department === 'string' ? department : undefined,
      availability: typeof availability === 'string' ? availability : undefined,
    });
    res.json(books);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to retrieve books' });
  }
});

router.post('/', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { book_title, author, publisher, category, ISBN, total_quantity, shelf_number, book_cover } =
      req.body;

    if (!book_title || !category || total_quantity === undefined || Number(total_quantity) < 1) {
      res.status(400).json({ message: 'Title, category, and a valid quantity are required' });
      return;
    }

    if (ISBN && (await findBookByIsbn(ISBN))) {
      res.status(400).json({ message: 'A book with this ISBN already exists' });
      return;
    }

    const book = await createBook(
      {
        book_title,
        author,
        publisher,
        category,
        ISBN,
        total_quantity: Number(total_quantity),
        shelf_number,
        book_cover,
      },
      req.user!.username!
    );

    res.status(201).json({ message: 'Book added successfully', book });
  } catch (error: any) {
    res.status(500).json({ message: error.message || 'Failed to add book' });
  }
});

router.put('/:id', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const bookId = req.params.id;
    const { book_title, author, publisher, category, ISBN, total_quantity, shelf_number, book_cover } =
      req.body;

    const result = await updateBook(
      bookId,
      {
        book_title,
        author,
        publisher,
        category,
        ISBN,
        total_quantity: Number(total_quantity),
        shelf_number,
        book_cover,
      },
      req.user!.username!
    );

    if (result.status === 'not_found') {
      res.status(404).json({ message: 'Book not found' });
      return;
    }
    if (result.status === 'invalid_quantity') {
      res.status(400).json({ message: 'Cannot decrease total quantity below currently borrowed book count' });
      return;
    }

    res.json({ message: 'Book updated successfully', book: result.book });
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to update book' });
  }
});

router.delete('/:id', authenticateToken, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const status = await deleteBook(req.params.id, req.user!.username!);
    if (status === 'not_found') {
      res.status(404).json({ message: 'Book not found' });
      return;
    }
    if (status === 'active_borrows') {
      res.status(400).json({ message: 'Cannot delete book: borrowers currently have active loans for this book' });
      return;
    }

    res.json({ message: 'Book deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to delete book' });
  }
});

export default router;
